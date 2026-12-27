// Development-only API. This module runs in Vite's Node process, never in React.
import type {
  Bounds, CellMarkerDto, CombatLogDto, Direction, GamePhase, GameStateResponse, GameSummaryDto,
  ItemType, Point, ShipDto, ShotOutcome, TurnAction, TurnDto,
} from '../src/types/game.ts';
import { coord, footprint, inside, key, shipCells } from '../src/geometry.ts';
import { check, inMap, occupied, place, randomFleet, separate, vectors } from './fleet.ts';
import { abilities, equipment, makePlayer, type Player } from './player.ts';

const colors = ['#22d3ee', '#fbbf24', '#34d399', '#fb7185', '#a78bfa', '#38bdf8', '#fb923c', '#f0abfc'];
const items = { SONAR_PING: 'Sonar', SALVO: 'Salve', SHIELD: 'Schutzboje' };
const duration = 45_000;
type Settings = Pick<GameSummaryDto, 'maxPlayers' | 'gridSize' | 'stormEnabled'>;

export class Room {
  code: string;
  players: Player[];
  settings!: Settings;
  phase: GamePhase = 'LOBBY';
  round = 1;
  turn?: TurnDto;
  current?: Player;
  deadline?: number;
  order: Player[] = [];
  bounds!: Bounds;
  nextBounds?: Bounds;
  markers = new Map<string, CellMarkerDto>();
  log: CombatLogDto[] = [];
  private turnSummary: string[] = [];
  sequence = 0;
  lastActivity = Date.now();

  constructor(code: string, host: Player, settings: Settings) {
    this.code = code;
    this.players = [host];
    this.configure(settings);
  }

  configure({ gridSize, maxPlayers, stormEnabled }: Settings) {
    check(this.phase === 'LOBBY' && [14, 18, 22].includes(gridSize)
      && Number.isInteger(maxPlayers) && maxPlayers >= Math.max(2, this.players.length)
      && maxPlayers <= 8 && typeof stormEnabled === 'boolean', 'Ungültige Einstellungen.');
    this.settings = { gridSize, maxPlayers, stormEnabled };
    this.bounds = { left: 0, top: 0, right: gridSize - 1, bottom: gridSize - 1 };
  }

  join(player: Player) {
    check(this.phase === 'LOBBY' && this.players.length < this.settings.maxPlayers, 'Raum nicht verfügbar.');
    check(!this.players.some((p) => p.name.toLowerCase() === player.name.toLowerCase()), 'Name bereits vergeben.');
    this.players.push(player);
  }

  private record(type: string, message: string) {
    this.log.push({ id: ++this.sequence, round: this.round, type, message });
    if (this.log.length > 50) this.log.shift();
  }

  start(now: number) {
    check(this.phase === 'LOBBY' && this.players.length >= (this.settings.maxPlayers === 2 ? 2 : 3),
      'Noch nicht genug Spieler.');
    this.phase = 'PLACEMENT';
    this.deadline = now + duration;
    for (const p of this.players) p.ships = randomFleet(p.id, this.settings.gridSize);
  }

  placement(p: Player, action: string, body: Record<string, unknown>, now: number) {
    check(this.phase === 'PLACEMENT', 'Aufstellung beendet.');
    if (action === 'ready') {
      p.ready = body.ready === true;
      if (this.players.every((player) => player.ready)) this.begin(now);
    } else {
      if (action === 'randomize') p.ships = randomFleet(p.id, this.settings.gridSize);
      else {
        check(action === 'ship' && (body.orientation === 'HORIZONTAL' || body.orientation === 'VERTICAL')
          && typeof body.x === 'number' && typeof body.y === 'number', 'Ungültige Platzierung.');
        place(p.ships, String(body.shipId), { x: body.x, y: body.y }, body.orientation, this.settings.gridSize);
      }
      p.ready = false;
    }
  }

  private begin(now: number) {
    for (const p of this.players) {
      if (!p.ready) p.ships = randomFleet(p.id, this.settings.gridSize);
      p.ready = true;
    }
    this.order = [...this.players];
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    const moved = separate(this.order.flatMap((p) => p.ships), this.settings.gridSize);
    this.startTurn(this.order[0], now);
    for (const p of this.players) {
      const shifted = moved.filter((s) => s.ownerId === p.id);
      if (shifted.length) p.notice = 'Platz angepasst: ' + shifted.map((s) => s.name + ' → ' + coord(s)).join(', ');
    }
  }

  private startTurn(player: Player, now: number) {
    this.phase = 'PLAYER_TURN';
    this.current = player;
    this.turnSummary = [];
    this.turn = { step: 'MOVEMENT', shotsLeft: 1, salvo: false, revision: ++this.sequence };
    this.deadline = now + duration;
    player.ships.forEach((s) => { s.movedThisTurn = false; });
    player.bounce = undefined;
    player.notice = '';
    player.rewards = [];
  }

  private move(p: Player, boat: ShipDto, direction: Direction, distance: number) {
    check(Object.hasOwn(vectors, direction), 'Richtung wählen.');
    const delta = vectors[direction];
    const taken = occupied(this.players.flatMap((q) => q.ships).filter((s) => s !== boat));
    const steps = Array.from({ length: distance }, (_, i) =>
      ({ ...boat, x: boat.x + delta.x * (i + 1), y: boat.y + delta.y * (i + 1) }));
    const path = steps.flatMap(shipCells);
    check(path.every((c) => inMap(c, this.settings.gridSize)), 'Der Weg führt aus dem Spielfeld.');
    boat.movedThisTurn = true;
    p.bounce = undefined;
    if (path.some((c) => taken.has(key(c)))) {
      p.bounce = { id: ++this.sequence, shipId: boat.id, direction };
      p.notice = 'Belegt! Dein Boot ist zurückgeprallt.';
    } else {
      const target = steps[steps.length - 1];
      boat.x = target.x;
      boat.y = target.y;
      p.notice = boat.name + ' bewegt.';
    }
    this.turnSummary.push(distance === 3 ? 'Späherfahrt' : 'Bewegung mit ' + boat.name);
  }

  private useItem(p: Player, action: Extract<TurnAction, {kind: 'ITEM'}>) {
    const { item } = action;
    check(Object.hasOwn(items, item) && p.inventory[item] > 0, 'Item nicht verfügbar.');
    if (item === 'SALVO') this.turn!.salvo = true;
    else {
      const { target, orientation } = action;
      check(inMap(target, this.settings.gridSize) && ['HORIZONTAL', 'VERTICAL'].includes(orientation), 'Ziel prüfen.');
      const cells = footprint(item, target, this.settings.gridSize, orientation);
      if (item === 'SONAR_PING') p.scan = cells;
      else p.shields.push({ cells, remaining: 2 });
    }
    p.inventory[item]--;
    p.notice = items[item] + ' aktiv.';
    this.turnSummary.push(items[item]);
  }

  private useAbility(p: Player, action: Extract<TurnAction, {kind: 'ABILITY'}>) {
    check(abilities(p).includes(action.ability), 'Fähigkeit nicht verfügbar.');
    if (action.ability === 'EXTENDED_MOVE') {
      this.move(p, p.ships.find((b) => b.type === 'SCOUT')!, action.direction, 3);
    } else if (action.ability === 'EXTRA_SHOT') {
      this.turn!.shotsLeft++;
      p.notice = 'Du darfst zweimal wählen.';
      this.turnSummary.push('Doppelwahl');
    } else {
      const ship = p.ships.find((b) => b.id === action.shipId);
      check(ship && !ship.sunk && ship.damaged.includes(true), 'Wähle ein aktives Boot mit fehlenden Ballons.');
      ship.damaged.fill(false);
      p.repaired = true;
      p.notice = 'Alle Ballons am ' + ship.name + ' sind wieder da.';
      this.turnSummary.push('Ballons aufgefüllt');
    }
  }

  play(p: Player, action: TurnAction, revision: number, now: number) {
    const turn = this.turn;
    check(this.phase === 'PLAYER_TURN' && this.current === p && turn && turn.revision === revision,
      'Dieser Schritt ist bereits vorbei.');
    if (turn.step === 'MOVEMENT') {
      if (action.kind === 'MOVE') {
        const boat = p.ships.find((s) => s.id === action.shipId);
        check(boat && !boat.sunk, 'Bitte ein aktives Boot wählen.');
        this.move(p, boat, action.direction, 1);
      } else check(action.kind === 'SKIP', 'Bewegung erwartet.');
      turn.step = 'ABILITY_OR_ITEM';
    } else if (turn.step === 'ABILITY_OR_ITEM') {
      if (action.kind === 'ITEM') this.useItem(p, action);
      else if (action.kind === 'ABILITY') this.useAbility(p, action);
      else check(action.kind === 'SKIP', 'Item oder Fähigkeit wählen.');
      turn.step = 'SHOOTING';
    } else {
      check(action.kind === 'SHOOT' && inMap(action.target, this.settings.gridSize), 'Ungültiges Feld.');
      this.select(p, action.target);
      turn.shotsLeft--;
      if (turn.shotsLeft === 0 || this.survivors().length <= 1 || p.rank) this.endTurn(now);
    }
    turn.revision = ++this.sequence;
  }

  private survivors() {
    return this.order.filter((p) => !p.rank);
  }

  private eliminate(target: Player, actor?: Player) {
    if (target.rank || target.ships.some((b) => !b.sunk)) return;
    target.rank = this.survivors().length;
    if (actor && actor !== target) {
      const draw = Math.random() * 85;
      const reward: ItemType = draw < 35 ? 'SONAR_PING' : draw < 65 ? 'SALVO' : 'SHIELD';
      actor.inventory[reward]++;
      actor.rewards.push(items[reward]);
    }
  }

  private select(actor: Player, target: Point) {
    const cells = this.turn!.salvo
      ? footprint('SALVO', target, this.settings.gridSize, 'HORIZONTAL')
      : [{ x: target.x, y: target.y }];
    const shotId = ++this.sequence;
    const results: string[] = [];
    for (const c of cells) {
      let outcome: ShotOutcome = 'MISS';
      let owner: string | null = null;
      let result = 'Wasser';
      let balloonPopped = false;
      const shield = this.players.flatMap((p) => p.shields)
        .find((s) => s.remaining && s.cells.some((point) => key(point) === key(c)));
      if (shield) {
        shield.remaining--;
        outcome = 'BLOCKED';
        result = 'Geschützt';
      } else {
        for (const player of this.players) {
          const boat = player.ships.find((b) => !b.sunk && shipCells(b).some((point) => key(point) === key(c)));
          if (!boat) continue;
          owner = player.name;
          const index = shipCells(boat).findIndex((point) => key(point) === key(c));
          balloonPopped = !boat.damaged[index];
          result = balloonPopped ? 'Ballon geplatzt' : 'Ballon schon geplatzt';
          boat.damaged[index] = true;
          boat.sunk = boat.damaged.every(Boolean);
          outcome = boat.sunk ? 'SUNK' : 'HIT';
          if (boat.sunk) result = boat.name + ' ausgeschieden';
          this.eliminate(player, actor);
          break;
        }
      }
      this.markers.set(key(c), {
        x: c.x, y: c.y, outcome, round: this.round, shooterName: actor.name, targetName: owner,
        shotId, balloonPopped,
      });
      const message = coord(c) + ' · ' + result + (owner ? ' (' + owner + ')' : '');
      this.turnSummary.push(message);
      if (outcome !== 'MISS' || cells.length === 1) results.push(message);
    }
    if (!results.length) results.push('Salve · Nur Wasser');
    if (actor.rewards.length) results.push('Bonus: ' + actor.rewards.join(', '));
    actor.notice = results.join(' / ');
    for (const p of this.players) p.shields = p.shields.filter((s) => s.remaining > 0);
  }

  private endTurn(now: number) {
    const player = this.current!;
    const index = this.order.indexOf(player);
    this.record('TURN', player.name + ' · ' + this.turnSummary.join(' / '));
    player.scan = [];
    this.current = undefined;
    this.turn = undefined;
    if (this.finish()) return;
    const next = this.order.slice(index + 1).find((p) => !p.rank);
    if (next) return this.startTurn(next, now);
    this.phase = 'ROUND_END_EVENTS';
    this.deadline = now + 1000;
  }

  private finish() {
    const alive = this.survivors();
    if (alive.length > 1) return false;
    if (alive[0]) alive[0].rank = 1;
    this.phase = 'FINISHED';
    this.deadline = undefined;
    this.nextBounds = undefined;
    return true;
  }

  private nextRound(now: number) {
    if (this.nextBounds) {
      this.bounds = this.nextBounds;
      this.nextBounds = undefined;
      this.record('STORM', 'Die sichere Zone ist kleiner geworden.');
      for (const player of this.survivors()) {
        for (const ship of player.ships.filter((b) => !b.sunk)) {
          const i = shipCells(ship).findIndex((c, i) => !ship.damaged[i] && !inside(c, this.bounds));
          if (i < 0) continue;
          ship.damaged[i] = true;
          ship.sunk = ship.damaged.every(Boolean);
          this.record('STORM', player.name + (ship.sunk
            ? ' · ' + ship.name + ' im Sturm ausgeschieden.' : ' verliert einen Ballon im Sturm.'));
        }
        this.eliminate(player);
      }
      if (this.finish()) return;
    }
    this.round++;
    const { left, top, right, bottom } = this.bounds;
    if (this.settings.stormEnabled && this.round % 2 === 0 && right > left) {
      const dx = Math.floor(Math.random() * 2);
      const dy = Math.floor(Math.random() * 2);
      this.nextBounds = { left: left + dx, top: top + dy, right: right - 1 + dx, bottom: bottom - 1 + dy };
    }
    this.startTurn(this.survivors()[0], now);
  }

  // Advance on requests. Each transition uses the previous deadline, never the polling interval.
  advance(now: number) {
    while (this.deadline !== undefined) {
      // Bots play early, but the public turn clock is the same for everyone.
      const at = this.current?.bot ? this.deadline - duration + 1200 : this.deadline;
      if (now < at) break;
      if (this.phase === 'PLACEMENT') this.begin(at);
      else if (this.phase === 'ROUND_END_EVENTS') this.nextRound(at);
      else if (this.current) {
        if (this.current.bot) {
          const n = this.settings.gridSize;
          this.select(this.current, { x: Math.floor(Math.random() * n), y: Math.floor(Math.random() * n) });
        } else {
          this.current.notice = 'Zeit abgelaufen';
          this.turnSummary.push(this.current.notice);
        }
        this.endTurn(at);
      } else break;
    }
  }

  reset() {
    check(this.phase === 'FINISHED', 'Das Spiel läuft noch.');
    this.phase = 'LOBBY';
    this.order = [];
    this.players = this.players.map((p) => ({ ...makePlayer(p.name, p.token, p.bot), id: p.id }));
    this.round = 1;
    this.markers.clear();
    this.log = [];
    this.configure(this.settings);
  }

  state(viewerId: string): GameStateResponse {
    const me = this.players.find((p) => p.id === viewerId)!;
    const { gridSize, maxPlayers, stormEnabled } = this.settings;
    const winner = this.phase === 'FINISHED' ? this.players.find((p) => p.rank === 1) : null;
    return {
      roomCode: this.code, gridSize, maxPlayers, phase: this.phase, roundNumber: this.round,
      hostId: this.players[0].id, currentTurnPlayerId: this.current?.id ?? null,
      currentTurnPlayerName: this.current?.name ?? null, hasShotThisTurn: false,
      winnerId: winner?.id ?? null, winnerName: winner?.name ?? null,
      zone: { enabled: stormEnabled, stormInset: 0, shrinksAfterRound: !!this.nextBounds,
        safeMin: 0, safeMax: gridSize - 1, bounds: this.bounds, nextBounds: this.nextBounds },
      players: this.players.map((p, i) => ({
        id: p.id, name: p.name, color: colors[i], host: i === 0, ready: p.ready, bot: p.bot,
        rank: this.phase === 'FINISHED' ? p.rank : undefined,
        eliminated: !!p.rank && p.rank !== 1,
        status: p.rank && p.rank !== 1 ? 'ELIMINATED' : !p.bot && Date.now() - p.lastSeen > 15000 ? 'DISCONNECTED' : 'ALIVE',
        aliveShips: p.ships.filter((b) => !b.sunk).length, totalShips: p.ships.length,
      })),
      myShips: me.ships, revealedShips: winner ? this.players.filter((p) => p !== me).flatMap((p) => p.ships) : [],
      deadline: this.deadline, turn: this.turn, markers: Array.from(this.markers.values()), combatLog: this.log,
      equipment: this.phase === 'PLAYER_TURN' || this.phase === 'ROUND_END_EVENTS'
        ? equipment(me, this.players) : undefined,
      notice: me.notice, bounce: me.bounce,
    };
  }
}
