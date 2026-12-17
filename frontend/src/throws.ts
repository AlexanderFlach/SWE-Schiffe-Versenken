import { key, shipCells } from './geometry.ts';
import type { CellMarkerDto, GameStateResponse, Point, ShipDto } from './types/game.ts';

export interface DartTarget {
  marker: CellMarkerDto;
  end: Point;
  pop: boolean;
  shipId?: string;
}

export interface Volley {
  id: string;
  from: Point;
  launcherId?: string;
  targets: DartTarget[];
  landed: boolean;
}

// Spring allows one selection per player per round. The mock can have multiple.
function shotId(marker: CellMarkerDto) {
  return marker.shotId === undefined ? marker.round + ':' + marker.shooterName : String(marker.shotId);
}

// The effect uses the same 16-unit coordinates as the boat art, independent of zoom.
function launchPoint(boat: ShipDto): Point {
  const cell = shipCells(boat)[Math.floor(boat.length / 2)];
  return { x: cell.x * 16 + (boat.orientation === 'HORIZONTAL' ? 14 : 9), y: cell.y * 16 + 9 };
}

function dartTarget(marker: CellMarkerDto, visible: ShipDto[], ownerId?: string): DartTarget {
  const pop = marker.balloonPopped ?? (marker.outcome === 'HIT' || marker.outcome === 'SUNK');
  if (pop) {
    for (const ship of visible) {
      if (ownerId && ship.ownerId !== ownerId) continue;
      const index = shipCells(ship).findIndex((p) => key(p) === key(marker));
      if (index < 0 || !ship.damaged[index]) continue;
      const offset = index === Math.floor(ship.length / 2) ? 4 : 8;
      const vertical = ship.orientation === 'VERTICAL';
      const end = { x: marker.x * 16 + (vertical ? 12 : offset), y: marker.y * 16 + (vertical ? offset : 4) };
      return { marker, end, shipId: ship.id, pop };
    }
  }
  // An unseen boat gets a single temporary balloon, never a hull or an orientation.
  return { marker, end: { x: marker.x * 16 + 8, y: marker.y * 16 + 8 }, pop };
}

export function newVolleys(previous: GameStateResponse, state: GameStateResponse,
  myPlayerId: string, selectedShipId: string | null): Volley[] {
  const known = new Map(previous.markers.map((m) => [key(m), shotId(m)]));
  const groups = new Map<string, Volley>();
  const myName = state.players.find((p) => p.id === myPlayerId)?.name;
  const visible = [...state.myShips, ...state.revealedShips];
  for (const marker of state.markers) {
    const id = shotId(marker);
    if (known.get(key(marker)) === id) continue;
    let group = groups.get(id);
    if (!group) {
      const fleet = marker.shooterName === myName ? previous.myShips.filter((b) => !b.sunk) : [];
      const launcher = fleet.find((b) => b.id === selectedShipId) ?? fleet[0];
      // Never use an opponent's position, even on the final reveal.
      const from = launcher ? launchPoint(launcher) : { x: state.gridSize * 8, y: -8 };
      group = { id, from, launcherId: launcher?.id, targets: [], landed: false };
      groups.set(id, group);
    }
    const ownerId = state.players.find((p) => p.name === marker.targetName)?.id;
    group.targets.push(dartTarget(marker, visible, ownerId));
  }
  return [...groups.values()];
}
