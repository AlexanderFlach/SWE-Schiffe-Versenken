import { randomUUID } from 'node:crypto';
import type { EquipmentDto, GameStateResponse, Point, ShipAbility, ShipDto } from '../src/types/game.ts';
import { key, shipCells } from '../src/geometry.ts';

export function makePlayer(name: string, token: string, bot = false) {
  return {
    id: randomUUID(), name, token, bot, ready: bot, ships: [] as ShipDto[],
    lastSeen: Date.now(), rank: undefined as number | undefined,
    // Mock fixtures for trying each control without waiting for a reward.
    inventory: { SONAR_PING: 1, SHIELD: 1, SALVO: 1 },
    repaired: false, shields: [] as EquipmentDto['shields'], scan: [] as Point[],
    rewards: [] as string[], notice: '', bounce: undefined as GameStateResponse['bounce'],
  };
}
export type Player = ReturnType<typeof makePlayer>;

export function abilities(player: Player): ShipAbility[] {
  const available: ShipAbility[] = [];
  for (const ship of player.ships) {
    if (ship.sunk) continue;
    if (ship.type === 'CARRIER') available.push('EXTRA_SHOT');
    if (ship.type === 'CRUISER' && !player.repaired &&
        player.ships.some((b) => !b.sunk && b.damaged.includes(true))) available.push('FULL_REPAIR');
    if (ship.type === 'SCOUT') available.push('EXTENDED_MOVE');
  }
  return available;
}

// Reveal contact cells only. Never return an unseen hull, type, token or inventory.
export function equipment(player: Player, players: Player[]): EquipmentDto {
  const scout = player.ships.find((b) => b.type === 'SCOUT' && !b.sunk);
  const nearby = scout ? shipCells(scout) : [];
  const visible = new Set(player.scan.map(key));
  const contacts = players.filter((p) => p !== player)
    .flatMap((p) => p.ships.filter((b) => !b.sunk).flatMap(shipCells))
    .filter((c) => visible.has(key(c)) || nearby.some((s) =>
      Math.abs(c.x - s.x) + Math.abs(c.y - s.y) === 1));
  return {
    inventory: player.inventory, abilities: abilities(player), contacts,
    scan: player.scan, shields: player.shields,
  };
}
