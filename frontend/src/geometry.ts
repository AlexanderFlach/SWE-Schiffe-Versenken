import type { Bounds, ItemType, Orientation, Point, ShipDto } from './types/game.ts';

export const coord = ({ x, y }: Point) => String.fromCharCode(65 + x) + (y + 1);
export const key = ({ x, y }: Point) => x + ',' + y;
export const inside = ({ x, y }: Point, b: Bounds) =>
  x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;

export function shipCells(ship: ShipDto): Point[] {
  return Array.from({ length: ship.length }, (_, i) => ({
    x: ship.x + (ship.orientation === 'HORIZONTAL' ? i : 0),
    y: ship.y + (ship.orientation === 'VERTICAL' ? i : 0),
  }));
}

// Shared shape for the targeting preview and the development server's mock response.
export function footprint(item: ItemType, { x, y }: Point, size: number, orientation: Orientation): Point[] {
  if (item === 'SONAR_PING') {
    return Array.from({ length: size }, (_, i) =>
      orientation === 'HORIZONTAL' ? { x: i, y } : { x, y: i });
  }
  const span = item === 'SHIELD' ? 2 : 3;
  const start = (n: number) => item === 'SHIELD' ? Math.min(n, size - span) : n - 1;
  return Array.from({ length: span * span }, (_, i) => ({
    x: start(x) + i % span,
    y: start(y) + Math.floor(i / span),
  })).filter((p) => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size);
}
