import { randomUUID } from 'node:crypto';
import type { Direction, Orientation, Point, ShipDto, ShipType } from '../src/types/game.ts';
import { key, shipCells } from '../src/geometry.ts';

const fleet: [ShipType, string, number][] = [
  ['CARRIER', 'Träger', 5],
  ['CRUISER', 'Kreuzer', 3],
  ['SCOUT', 'Späher', 2],
];

export const vectors: Record<Direction, Point> = {
  UP: { x: 0, y: -1 }, DOWN: { x: 0, y: 1 }, LEFT: { x: -1, y: 0 }, RIGHT: { x: 1, y: 0 },
};

export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export function inMap(p: Point, size: number) {
  return Number.isInteger(p?.x) && Number.isInteger(p?.y)
    && p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

export function occupied(boats: ShipDto[]) {
  return new Set(boats.filter((b) => !b.sunk).flatMap(shipCells).map(key));
}

export function fits(ship: ShipDto, size: number, taken: Set<string>) {
  return shipCells(ship).every((p) => inMap(p, size) && !taken.has(key(p)));
}

// Search outward in single-cell steps, preserving the boat's orientation.
function nearestFree(ship: ShipDto, size: number, taken: Set<string>): Point {
  const queue: Point[] = [{ x: ship.x, y: ship.y }];
  const seen = new Set([key(ship)]);
  for (const p of queue) {
    if (fits({ ...ship, ...p }, size, taken)) return p;
    for (const v of Object.values(vectors)) {
      const next = { x: p.x + v.x, y: p.y + v.y };
      if (inMap(next, size) && !seen.has(key(next))) {
        seen.add(key(next));
        queue.push(next);
      }
    }
  }
  throw new Error('Kein freier Platz für dieses Boot.');
}

export function randomFleet(ownerId: string, size: number) {
  const boats: ShipDto[] = [];
  for (const [type, name, length] of fleet) {
    const ship: ShipDto = {
      id: randomUUID(), ownerId, type, name, length, sunk: false, movedThisTurn: false,
      x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size),
      orientation: Math.random() < 0.5 ? 'HORIZONTAL' : 'VERTICAL',
      damaged: Array(length).fill(false),
    };
    Object.assign(ship, nearestFree(ship, size, occupied(boats)));
    boats.push(ship);
  }
  return boats;
}

export function place(boats: ShipDto[], id: string, position: Point, orientation: Orientation, size: number) {
  const ship = boats.find((b) => b.id === id);
  check(ship && ['HORIZONTAL', 'VERTICAL'].includes(orientation), 'Ungültiges Boot oder Ausrichtung.');
  const proposal = { ...ship, x: position.x, y: position.y, orientation };
  check(fits(proposal, size, occupied(boats.filter((b) => b !== ship))), 'Feld außerhalb der Karte oder bereits belegt.');
  Object.assign(ship, proposal);
}

// Reserve uncontested positions before relocating conflicting boats.
export function separate(boats: ShipDto[], size: number) {
  const taken = new Set<string>();
  const displaced: ShipDto[] = [];
  for (const boat of boats) {
    if (fits(boat, size, taken)) shipCells(boat).forEach((p) => taken.add(key(p)));
    else displaced.push(boat);
  }
  for (const boat of displaced) {
    Object.assign(boat, nearestFree(boat, size, taken));
    shipCells(boat).forEach((p) => taken.add(key(p)));
  }
  return displaced;
}
