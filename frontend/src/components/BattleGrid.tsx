import { useDarts } from '../useDarts';
import { DartLayer } from './DartLayer';
import { BoatSegment } from './Boat';
import type { Draft } from './TurnPanel';
import { footprint, inside, key as pointKey, shipCells as getShipCells } from '../geometry';
import { useMemo, useState } from 'react';
import type {
  CellMarkerDto,
  Direction,
  GameStateResponse,
  Orientation,
  PlayerPublicDto,
  ShipDto,
} from '../types/game';

interface BattleGridProps {
  state: GameStateResponse;
  myPlayerId: string;
  busy: boolean;
  mode: 'MOVE' | 'SHOOT' | 'TARGET' | null;
  draft: Draft;
  selectedShipId: string | null;
  placementOrientation: Orientation;
  onSelectShip: (shipId: string | null) => void;
  onMoveShip: (shipId: string, direction: Direction) => void;
  onPlaceShip: (shipId: string, x: number, y: number, orientation: Orientation) => void;
  onTarget: (x: number, y: number) => void;
}

interface ShipCellInfo {
  ship: ShipDto;
  segmentIndex: number;
  damaged: boolean;
  owner: PlayerPublicDto | undefined;
  isMine: boolean;
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function BattleGrid({
  state,
  myPlayerId,
  busy,
  mode,
  draft,
  selectedShipId,
  placementOrientation,
  onSelectShip,
  onMoveShip,
  onPlaceShip,
  onTarget,
}: BattleGridProps) {
  const [zoom, setZoom] = useState(false);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const gridSize = state.gridSize;
  const darts = useDarts(state, myPlayerId, selectedShipId);

  const playerById = useMemo(() => {
    const map = new Map<string, PlayerPublicDto>();
    for (const p of state.players) {
      map.set(p.id, p);
    }
    return map;
  }, [state.players]);

  const markerMap = useMemo(() => {
    const map = new Map<string, CellMarkerDto>();
    for (const m of state.markers) {
      map.set(coordKey(m.x, m.y), m);
    }
    return map;
  }, [state.markers]);

  const shipCellMap = useMemo(() => {
    const map = new Map<string, ShipCellInfo>();
    const allVisible = [...state.revealedShips, ...state.myShips];
    for (const ship of allVisible) {
      const cells = getShipCells(ship);
      cells.forEach((c, idx) => {
        const existing = map.get(coordKey(c.x, c.y));
        if (existing && !existing.ship.sunk && ship.sunk) return;
        map.set(coordKey(c.x, c.y), {
          ship,
          segmentIndex: idx,
          damaged: ship.damaged[idx] ?? false,
          owner: playerById.get(ship.ownerId),
          isMine: ship.ownerId === myPlayerId,
        });
      });
    }
    return map;
  }, [state.myShips, state.revealedShips, playerById, myPlayerId]);

  const selectedShip = useMemo(
    () => state.myShips.find((s) => s.id === selectedShipId) ?? null,
    [state.myShips, selectedShipId],
  );

  // Only visible obstructions can constrain the move preview.
  const moveTargets = useMemo(() => {
    const targets = new Map<string, Direction>();
    if (
      mode !== 'MOVE' ||
      !selectedShip ||
      selectedShip.sunk ||
      selectedShip.movedThisTurn
    ) {
      return targets;
    }

    const dirs: Array<{ dir: Direction; dx: number; dy: number }> = [
      { dir: 'UP', dx: 0, dy: -1 },
      { dir: 'DOWN', dx: 0, dy: 1 },
      { dir: 'LEFT', dx: -1, dy: 0 },
      { dir: 'RIGHT', dx: 1, dy: 0 },
    ];

    for (const { dir, dx, dy } of dirs) {
      const nextCells: Array<{ x: number; y: number }> = [];
      let valid = true;
      for (let i = 0; i < selectedShip.length; i++) {
        const cx = (selectedShip.orientation === 'HORIZONTAL' ? selectedShip.x + i : selectedShip.x) + dx;
        const cy = (selectedShip.orientation === 'VERTICAL' ? selectedShip.y + i : selectedShip.y) + dy;
        if (cx < 0 || cy < 0 || cx >= gridSize || cy >= gridSize) {
          valid = false;
          break;
        }
        const occupant = shipCellMap.get(coordKey(cx, cy));
        if (occupant && occupant.isMine && occupant.ship.id !== selectedShip.id && !occupant.ship.sunk) {
          valid = false;
          break;
        }
        nextCells.push({ x: cx, y: cy });
      }
      if (!valid) continue;

      // Highlight the leading edge cell (or first non-overlapping cell) for clicking
      const currentSet = new Set(getShipCells(selectedShip).map((c) => coordKey(c.x, c.y)));
      for (const nc of nextCells) {
        const k = coordKey(nc.x, nc.y);
        if (!currentSet.has(k)) {
          targets.set(k, dir);
        }
      }
    }
    return targets;
  }, [mode, selectedShip, gridSize, shipCellMap]);

  // Preview only visible constraints. The server validates the actual placement.
  const placementPreview = useMemo(() => {
    if (state.phase !== 'PLACEMENT' || !selectedShip || !hoverCell) return null;
    const cells = getShipCells({ ...selectedShip, ...hoverCell, orientation: placementOrientation });
    const invalid = cells.some(({ x, y }) => {
      const other = shipCellMap.get(coordKey(x, y));
      return x >= gridSize || y >= gridSize || (other?.isMine && other.ship.id !== selectedShip.id);
    });
    return { keys: new Set(cells.map(({ x, y }) => coordKey(x, y))), invalid };
  }, [state.phase, selectedShip, hoverCell, placementOrientation, gridSize, shipCellMap]);

  const handleCellClick = (x: number, y: number) => {
    const key = coordKey(x, y);
    const occupant = shipCellMap.get(key);

    if (state.phase === 'PLACEMENT') {
      if (occupant?.isMine && occupant.ship.id !== selectedShipId) {
        onSelectShip(occupant.ship.id);
        return;
      }
      if (selectedShip) {
        onPlaceShip(selectedShip.id, x, y, placementOrientation);
      }
      return;
    }

    if (mode === 'MOVE') {
      const moveDir = moveTargets.get(key);
      if (moveDir && selectedShip) {
        onMoveShip(selectedShip.id, moveDir);
      } else if (occupant?.isMine && !occupant.ship.sunk) {
        onSelectShip(occupant.ship.id === selectedShipId ? null : occupant.ship.id);
      }
    } else if (mode === 'TARGET' || (mode === 'SHOOT' && !(occupant?.isMine && !occupant.ship.sunk))) {
      // The current server rejects targeting your own active boats.
      onTarget(x, y);
    }
  };

  const contacts = new Set(state.equipment?.contacts.map(pointKey));
  const scan = new Set(state.equipment?.scan.map(pointKey));
  const shields = new Set(state.equipment?.shields.flatMap((s) => s.cells.map(pointKey)));
  const anchor = draft.target ?? hoverCell;
  const area = state.turn?.salvo ? 'SALVO'
    : draft.tool === 'SONAR_PING' || draft.tool === 'SHIELD' ? draft.tool : null;
  const preview = new Set(mode === 'TARGET' && anchor
    ? (area ? footprint(area, anchor, gridSize, draft.orientation) : [anchor]).map(pointKey) : []);
  const bounds = state.zone.bounds ?? {
    top: state.zone.safeMin, left: state.zone.safeMin, bottom: state.zone.safeMax, right: state.zone.safeMax,
  };
  const colLetters = Array.from({ length: gridSize }, (_, i) => String.fromCharCode(65 + i));
  const directionArrow: Record<Direction, string> = {
    UP: '▲',
    DOWN: '▼',
    LEFT: '◄',
    RIGHT: '►',
  };

  const columns = { gridTemplateColumns: `22px repeat(${gridSize}, minmax(0, 1fr))` };
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 md:p-4 shadow-2xl select-none">
      <button type="button" className="mb-2 lg:hidden text-xs font-bold text-cyan-200"
        aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
        {zoom ? '− Ganze Karte' : '+ Karte vergrößern'}
      </button>
      <div className={zoom ? 'map-scroll' : ''}>
        <div style={{ '--map-width': (22 + gridSize * 36) + 'px' } as React.CSSProperties}>
          {/* Column headers */}
          <div className="grid mb-1" style={columns}>
            <div />
            {colLetters.map((letter) => (
              <div
                key={letter}
                className="text-center text-[10px] md:text-xs font-mono font-bold text-slate-400"
              >
                {letter}
              </div>
            ))}
          </div>

          {/* Rows */}
          <div className="sea">
            {Array.from({ length: gridSize }, (_, y) => (
              <div
                key={y}
                className="grid items-center"
                style={columns}
              >
                <div className="text-right pr-1.5 text-[10px] md:text-xs font-mono font-bold text-slate-400">
                  {y + 1}
                </div>

                {Array.from({ length: gridSize }, (__, x) => {
                  const key = coordKey(x, y);
                  const occupant = shipCellMap.get(key);
                  const impact = darts.incoming.get(key);
                  const marker = impact ? undefined : markerMap.get(key);
                  const retired = occupant?.ship.sunk && !darts.retiring.has(occupant.ship.id);
                  const moveDir = moveTargets.get(key);
                  const isStorm = state.zone.enabled && !inside({ x, y }, bounds);
                  const isNextStormRing = !isStorm && state.zone.enabled && state.zone.shrinksAfterRound &&
                    (state.zone.nextBounds ? !inside({ x, y }, state.zone.nextBounds)
                      : x === bounds.left || y === bounds.top || x === bounds.right || y === bounds.bottom);
                  const selected = occupant?.isMine && occupant.ship.id === selectedShipId
                    && (state.phase === 'PLACEMENT' || mode === 'MOVE');
                  const canShootHere = mode === 'SHOOT' && !(occupant?.isMine && !occupant.ship.sunk);
                  const bounce = state.bounce?.shipId === occupant?.ship.id ? state.bounce : undefined;
                  const cellBg = [
                    isStorm ? 'storm-pattern' : isNextStormRing ? 'next-ring' : '',
                    moveDir && 'move-cell', selected && 'chosen-boat', scan.has(key) && 'scan',
                    shields.has(key) && 'protected-cell', preview.has(key) && 'target-area',
                    draft.target && pointKey(draft.target) === key && 'target-anchor',
                    placementPreview?.keys.has(key) && (placementPreview.invalid ? 'bad-placement' : 'target-area'),
                  ].filter(Boolean).join(' ');
                  const label = [
                    colLetters[x] + (y + 1),
                    occupant && occupant.ship.name + (occupant.damaged ? ' · Ballon fehlt' : ' · Ballon'),
                    occupant && occupant.segmentIndex === Math.floor(occupant.ship.length / 2)
                      && (occupant.ship.sunk ? 'Affe sitzt' : 'Affe an Bord'),
                    contacts.has(key) && 'Kontakt', shields.has(key) && 'Geschützt',
                    marker && 'Runde ' + marker.round + ' · ' + marker.outcome,
                  ].filter(Boolean).join(' · ');
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={busy || (state.phase !== 'PLACEMENT' && mode === null) || (mode === 'SHOOT' && !canShootHere)}
                      onMouseEnter={() => setHoverCell({ x, y })}
                      onMouseLeave={() => setHoverCell(null)}
                      onFocus={() => setHoverCell({ x, y })}
                      onBlur={() => setHoverCell(null)}
                      aria-label={label}
                      onClick={() => handleCellClick(x, y)}
                      title={
                        marker
                          ? `${colLetters[x]}${y + 1} · Runde ${marker.round}: ${marker.shooterName} (${marker.outcome})`
                          : `${colLetters[x]}${y + 1}`
                      }
                      className={`water-cell ${cellBg}`}
                    >
                      {occupant && (
                        <span key={bounce?.id} className={`boat-wrap ${retired ? 'out' : ''}`}
                          data-bounce={bounce?.direction}>
                          <BoatSegment index={occupant.segmentIndex} length={occupant.ship.length}
                            orientation={occupant.ship.orientation}
                            popped={occupant.damaged && impact?.shipId !== occupant.ship.id}
                            retired={retired} throwing={darts.throwing.has(occupant.ship.id)}
                            color={occupant.owner?.color ?? 'var(--state-ship)'} />
                        </span>
                      )}
                      {contacts.has(key) && <span className="contact">◆</span>}
                      {/* Move arrow overlay */}
                      {moveDir && (
                        <span className="relative z-10 text-xs md:text-sm font-black text-slate-950 drop-shadow">
                          {directionArrow[moveDir]}
                        </span>
                      )}

                      {marker && !moveDir && (
                        <span key={marker.round + marker.outcome + marker.shooterName}
                          className={`mark ${marker.outcome} ${occupant || contacts.has(key) ? 'corner' : ''}`}>
                          {marker.outcome === 'MISS' ? '○' : marker.outcome === 'BLOCKED' ? '⬡'
                            : marker.outcome === 'SUNK' ? '⚑' : '✹'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {darts.volleys.map((volley) => (
              <DartLayer key={volley.id} volley={volley} gridSize={gridSize} setVolleys={darts.setVolleys} />
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300 pt-3">
        <span>○ Wasser</span><span>✹ Ballon geplatzt</span><span>⚑ Ausgeschieden</span>
        {state.equipment && <><span>◆ Kontakt</span><span>⬡ Geschützt</span></>}
        {state.zone.enabled && <span>▧ Sturm</span>}
      </div>
    </div>
  );
}
