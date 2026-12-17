import assert from 'node:assert/strict';
import test from 'node:test';
import { newVolleys } from '../src/throws.ts';
import { footprint, key, shipCells } from '../src/geometry.ts';
import type { TurnAction } from '../src/types/game.ts';
import { inMap, occupied } from './fleet.ts';
import { makePlayer, type Player } from './player.ts';
import { Room } from './room.ts';

function placement(maxPlayers = 2, gridSize = 14) {
  const room = new Room('ABCD', makePlayer('Ada', 'secret-A'), { maxPlayers, gridSize, stormEnabled: true });
  for (let i = 1; i < maxPlayers; i++) room.join(makePlayer('Flo' + i, 'secret-' + i));
  room.start(0);
  return room;
}

function arrange(p: Player, x: number) {
  p.ships.forEach((s, i) => Object.assign(s, { x, y: 1 + i * 4, orientation: 'HORIZONTAL' }));
}

function ready(room: Room) {
  for (const p of room.players) room.placement(p, 'ready', { ready: true }, 0);
}

// Make test positions independent of turn order and random auto-placement.
function game() {
  const room = placement();
  ready(room);
  const [a, b] = room.order;
  arrange(a, 0);
  arrange(b, 8);
  const act = (action: TurnAction) => room.play(room.current!, action, room.turn!.revision, room.deadline! - 1);
  const skip = () => act({ kind: 'SKIP' });
  const shoot = (x: number, y: number) => act({ kind: 'SHOOT', target: { x, y } });
  return { room, a, b, act, skip, shoot };
}

test('placement stays private, rejects own overlap, then resolves conflicts by the nearest cell', () => {
  const room = placement();
  const [a, b] = room.players;
  arrange(a, 0);
  arrange(b, 8);
  const put = (x: number, y: number) => room.placement(b, 'ship',
    { shipId: b.ships[0].id, x, y, orientation: 'HORIZONTAL' }, 0);
  assert.throws(() => put(8, 5));
  assert.throws(() => put(10, 0));
  put(0, 8); // Directly beside Ada's Scout.
  assert.equal(room.state(a.id).equipment, undefined);
  assert.deepEqual(room.state(a.id).revealedShips, []);
  put(0, 1);
  assert.equal(occupied(room.players.flatMap((p) => p.ships)).size, 15);
  ready(room);
  assert.equal(occupied(room.players.flatMap((p) => p.ships)).size, 20);
  assert.equal(room.order[0].ships[0].y, 1);
  assert.equal(Math.abs(room.order[1].ships[0].y - 1), 1);
  assert.match(room.order[1].notice, /angepasst/);
});

test('45-second placement timeout and turn deadlines work on every map', () => {
  for (const size of [14, 18, 22]) {
    const room = placement(8, size);
    room.advance(44999);
    assert.equal(room.phase, 'PLACEMENT');
    room.advance(45000);
    assert.equal(room.phase, 'PLAYER_TURN');
    const boats = room.players.flatMap((p) => p.ships);
    assert.equal(occupied(boats).size, 80);
    assert.ok(boats.flatMap(shipCells).every((c) => inMap(c, size)));
    assert.deepEqual(room.current!.ships.map((b) => [b.type, b.length]), [['CARRIER', 5], ['CRUISER', 3], ['SCOUT', 2]]);
    room.advance(89999);
    assert.equal(room.current, room.order[0]);
    room.advance(90000);
    assert.equal(room.current, room.order[1]);
  }
});

test('a bounce spends only movement, is private and cannot be replayed', () => {
  const { room, a, b, act, shoot } = game();
  const ship = a.ships[0];
  b.ships[0].x = 5;
  const revision = room.turn!.revision;
  assert.throws(() => room.play(b, { kind: 'SKIP' }, revision, 0));
  assert.throws(() => act({ kind: 'MOVE', shipId: ship.id, direction: 'LEFT' }));
  act({ kind: 'MOVE', shipId: ship.id, direction: 'RIGHT' });
  assert.equal(ship.x, 0);
  assert.equal(room.turn!.step, 'ABILITY_OR_ITEM');
  assert.equal(room.state(a.id).bounce?.shipId, ship.id);
  assert.equal(room.state(b.id).bounce, undefined);
  assert.throws(() => room.play(a, { kind: 'SKIP' }, revision, 1));
  act({ kind: 'ITEM', item: 'SONAR_PING', orientation: 'HORIZONTAL', target: { x: 2, y: 1 } });
  assert.equal(room.turn!.step, 'SHOOTING');
  assert.deepEqual(room.state(a.id).equipment!.contacts, shipCells(b.ships[0]));
  assert.deepEqual(room.state(b.id).equipment!.scan, []);
  assert.equal(a.inventory.SONAR_PING, 0);
  assert.throws(() => act({ kind: 'ITEM', item: 'SALVO' }));
  shoot(5, 1);
  assert.deepEqual(room.state(a.id).equipment!.contacts, []);
  assert.equal(room.current, b);
  assert.match(room.log.at(-1)!.message, /Sonar.*F2.*Ballon geplatzt/);
  assert.doesNotMatch(room.log.at(-1)!.message, /A2|C2|zurückgeprallt/);
});

test('Scout moves three additional cells after another boat moves and reveals adjacent contacts only', () => {
  const { room, a, b, act } = game();
  b.ships[2].x = 5;
  act({ kind: 'MOVE', shipId: a.ships[1].id, direction: 'DOWN' });
  act({ kind: 'ABILITY', ability: 'EXTENDED_MOVE', direction: 'RIGHT' });
  assert.equal(a.ships[1].y, 6);
  assert.equal(a.ships[2].x, 3);
  assert.deepEqual(room.state(a.id).equipment!.contacts, [{ x: 5, y: 9 }]);
  assert.deepEqual(room.state(b.id).equipment!.contacts, [{ x: 4, y: 9 }]);
  assert.ok(!JSON.stringify(room.state(a.id)).includes(b.ships[2].id));
  assert.ok(!JSON.stringify(room.state(a.id)).includes(b.token));
  assert.equal(room.turn!.step, 'SHOOTING');
});

test('Scout checks the whole route and can bounce after its own normal movement', () => {
  const { room, a, b, act } = game();
  b.ships[2].x = 3;
  act({ kind: 'MOVE', shipId: a.ships[2].id, direction: 'RIGHT' });
  act({ kind: 'ABILITY', ability: 'EXTENDED_MOVE', direction: 'RIGHT' });
  assert.equal(a.ships[2].x, 1);
  assert.equal(a.bounce?.shipId, a.ships[2].id);
  assert.equal(room.turn!.step, 'SHOOTING');
});

test('shield blocks exactly two selections from either player, including at the map edge', () => {
  const { room, a, b, act, skip, shoot } = game();
  skip();
  act({ kind: 'ITEM', item: 'SHIELD', target: { x: 13, y: 13 }, orientation: 'HORIZONTAL' });
  assert.deepEqual(a.shields[0].cells.map(key), ['12,12', '13,12', '12,13', '13,13']);
  shoot(13, 13);
  assert.equal(a.shields[0].remaining, 1);
  assert.equal(room.state(b.id).markers[0].outcome, 'BLOCKED');
  assert.deepEqual(room.state(b.id).equipment!.shields, []);
  skip(); skip(); shoot(12, 12);
  assert.deepEqual(a.shields, []);
  room.advance(room.deadline!);
  skip(); skip(); shoot(13, 13);
  assert.equal(room.markers.get('13,13')!.outcome, 'MISS');
});

test('salvo affects a 3×3 square including own balloons and clips at a corner', () => {
  const { room, a, act, skip, shoot } = game();
  assert.equal(footprint('SALVO', { x: 0, y: 0 }, 14, 'HORIZONTAL').length, 4);
  skip();
  act({ kind: 'ITEM', item: 'SALVO' });
  shoot(1, 2);
  assert.deepEqual(a.ships[0].damaged, [true, true, true, false, false]);
  assert.equal(room.markers.size, 9);
  assert.equal(a.inventory.SALVO, 0);
});

test('extra choice, fixed markers, repeated cells, hidden boat type and single-use repair', () => {
  const { room, a, b, act, skip, shoot } = game();
  skip();
  act({ kind: 'ABILITY', ability: 'EXTRA_SHOT' });
  shoot(8, 1);
  assert.equal(room.current, a);
  assert.equal(room.turn!.shotsLeft, 1);
  shoot(8, 1);
  assert.match(room.log.at(-1)!.message, /schon geplatzt/);
  assert.doesNotMatch(room.log.at(-1)!.message, /Träger/);
  act({ kind: 'MOVE', shipId: b.ships[0].id, direction: 'DOWN' });
  assert.equal(room.markers.get('8,1')!.outcome, 'HIT');
  assert.throws(() => act({ kind: 'ABILITY', ability: 'FULL_REPAIR', shipId: b.ships[1].id }));
  act({ kind: 'ABILITY', ability: 'FULL_REPAIR', shipId: b.ships[0].id });
  assert.ok(b.ships[0].damaged.every((d) => !d));
  shoot(8, 2);
  assert.ok(!room.state(b.id).equipment!.abilities.includes('FULL_REPAIR'));
});

test('the last balloon announces the boat, awards one item, ranks and resets', () => {
  const { room, a, b, skip, shoot } = game();
  for (const ship of b.ships) {
    ship.damaged.fill(true);
    ship.sunk = true;
  }
  b.ships[2].sunk = false;
  b.ships[2].damaged[1] = false;
  skip(); skip(); shoot(9, 9);
  assert.equal(room.state(a.id).winnerId, a.id);
  assert.deepEqual([a.rank, b.rank], [1, 2]);
  assert.equal(room.markers.get('9,9')!.outcome, 'SUNK');
  assert.ok(room.log.at(-1)!.message.includes('Späher ausgeschieden (' + b.name + ')'));
  assert.equal(Object.values(a.inventory).reduce((x, y) => x + y), 4);
  assert.equal(room.state(a.id).revealedShips.length, 3);
  room.reset();
  assert.equal(room.phase, 'LOBBY');
  assert.equal(room.markers.size, 0);
  assert.equal(room.state(a.id).players.length, 2);
});

test('round events preview the next storm and shrink by one only after two rounds', () => {
  const { room } = game();
  room.advance(90000);
  assert.equal(room.phase, 'ROUND_END_EVENTS');
  room.advance(91000);
  assert.equal(room.round, 2);
  assert.equal(room.bounds.right - room.bounds.left + 1, 14);
  const preview = room.nextBounds!;
  assert.equal(preview.right - preview.left + 1, 13);
  room.advance(182000);
  assert.equal(room.round, 3);
  assert.deepEqual(room.bounds, preview);
  assert.equal(room.nextBounds, undefined);
});

test('a throw starts on the selected deck only for its owner and reveals no hidden ship', () => {
  const { room, a, b, skip, shoot } = game();
  b.ships[1].orientation = 'VERTICAL';
  skip(); skip();
  const before = room.state(a.id);
  const otherBefore = room.state(b.id);
  shoot(8, 6);
  const after = room.state(a.id);
  const [outgoing] = newVolleys(before, after, a.id, a.ships[2].id);
  assert.equal(outgoing.launcherId, a.ships[2].id);
  assert.equal(outgoing.targets[0].shipId, undefined);
  assert.deepEqual(outgoing.targets[0].end, { x: 8 * 16 + 8, y: 6 * 16 + 8 });
  const [incoming] = newVolleys(otherBefore, room.state(b.id), b.id, null);
  assert.equal(incoming.launcherId, undefined);
  assert.ok(incoming.from.y < 0);
  assert.equal(incoming.targets[0].shipId, b.ships[1].id);
  assert.deepEqual(incoming.targets[0].end, { x: 8 * 16 + 12, y: 6 * 16 + 4 });
  assert.deepEqual(newVolleys(after, room.state(a.id), a.id, null), []);
});

test('two choices on the same balloon animate two darts and only one pop', () => {
  const { room, a, act, skip, shoot } = game();
  skip();
  act({ kind: 'ABILITY', ability: 'EXTRA_SHOT' });
  const start = room.state(a.id);
  shoot(8, 1);
  const first = room.state(a.id);
  shoot(8, 1);
  const second = room.state(a.id);
  const [one] = newVolleys(start, first, a.id, null);
  const [two] = newVolleys(first, second, a.id, null);
  assert.notEqual(one.id, two.id);
  assert.equal(one.targets[0].pop, true);
  assert.equal(two.targets[0].pop, false);
});

test('a salvo is a single volley and only new balloons get confetti', () => {
  const { room, a, act, skip, shoot } = game();
  skip();
  act({ kind: 'ITEM', item: 'SALVO' });
  const before = room.state(a.id);
  shoot(9, 1);
  const volleys = newVolleys(before, room.state(a.id), a.id, null);
  assert.equal(volleys.length, 1);
  assert.equal(volleys[0].targets.length, 9);
  assert.equal(volleys[0].targets.filter((t) => t.pop).length, 3);
});

test('original Spring markers only animate when newly observed', () => {
  const { room, a, b } = game();
  const before = room.state(a.id);
  const after = room.state(a.id);
  after.markers = [{ x: 9, y: 9, outcome: 'SUNK', round: 1, shooterName: a.name, targetName: b.name }];
  assert.equal(newVolleys(before, after, a.id, null)[0].targets[0].pop, true);
  assert.deepEqual(newVolleys(after, structuredClone(after), a.id, null), []);
  const repeat = { ...after, markers: [{ ...after.markers[0], round: 2, outcome: 'ALREADY_HIT' as const }] };
  assert.equal(newVolleys(after, repeat, a.id, null)[0].targets[0].pop, false);
});
