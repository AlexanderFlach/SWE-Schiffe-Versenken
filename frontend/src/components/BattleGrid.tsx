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
  isMyTurn: boolean;
  mode: 'MOVE' | 'SHOOT';
  selectedShipId: string | null;
  placementOrientation: Orientation;
  onSelectShip: (shipId: string | null) => void;
  onMoveShip: (shipId: string, direction: Direction) => void;
  onPlaceShip: (shipId: string, x: number, y: number, orientation: Orientation) => void;
  onShoot: (x: number, y: number) => void;
}

interface ShipCellInfo {
  ship: ShipDto;
  segmentIndex: number;
  damaged: boolean;
  owner: PlayerPublicDto | undefined;
  isMine: boolean;
}

function getShipCells(ship: ShipDto): Array<{ x: number; y: number }> {
  const list: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < ship.length; i++) {
    list.push({
      x: ship.orientation === 'HORIZONTAL' ? ship.x + i : ship.x,
      y: ship.orientation === 'VERTICAL' ? ship.y + i : ship.y,
    });
  }
  return list;
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function BattleGrid({
  state,
  myPlayerId,
  isMyTurn,
  mode,
  selectedShipId,
  placementOrientation,
  onSelectShip,
  onMoveShip,
  onPlaceShip,
  onShoot,
}: BattleGridProps) {
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const gridSize = state.gridSize;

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

  // Compute valid orthogonal move target cells for the selected ship during IN_PROGRESS
  const moveTargets = useMemo(() => {
    const targets = new Map<string, Direction>();
    if (
      state.phase !== 'IN_PROGRESS' ||
      !isMyTurn ||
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
  }, [state.phase, isMyTurn, selectedShip, gridSize, shipCellMap]);

  // Placement ghost preview
  const placementPreviewCells = useMemo(() => {
    const set = new Set<string>();
    if (state.phase !== 'PLACEMENT' || !selectedShip || !hoverCell) {
      return set;
    }
    for (let i = 0; i < selectedShip.length; i++) {
      const cx = placementOrientation === 'HORIZONTAL' ? hoverCell.x + i : hoverCell.x;
      const cy = placementOrientation === 'VERTICAL' ? hoverCell.y + i : hoverCell.y;
      if (cx >= 0 && cy >= 0 && cx < gridSize && cy < gridSize) {
        set.add(coordKey(cx, cy));
      }
    }
    return set;
  }, [state.phase, selectedShip, hoverCell, placementOrientation, gridSize]);

  const handleCellClick = (x: number, y: number) => {
    const key = coordKey(x, y);
    const occupant = shipCellMap.get(key);

    if (state.phase === 'PLACEMENT') {
      if (occupant?.isMine) {
        onSelectShip(occupant.ship.id);
        return;
      }
      if (selectedShip) {
        onPlaceShip(selectedShip.id, x, y, placementOrientation);
      }
      return;
    }

    if (state.phase !== 'IN_PROGRESS' || !isMyTurn) {
      if (occupant?.isMine) {
        onSelectShip(occupant.ship.id);
      }
      return;
    }

    // In IN_PROGRESS & my turn:
    const moveDir = moveTargets.get(key);
    if (mode === 'MOVE' && moveDir && selectedShip) {
      onMoveShip(selectedShip.id, moveDir);
      return;
    }

    if (occupant?.isMine && !occupant.ship.sunk) {
      onSelectShip(occupant.ship.id === selectedShipId ? null : occupant.ship.id);
      return;
    }

    if (mode === 'SHOOT' && !state.hasShotThisTurn) {
      onShoot(x, y);
      return;
    }

    if (mode === 'MOVE' && moveDir && selectedShip) {
      onMoveShip(selectedShip.id, moveDir);
    }
  };

  const colLetters = Array.from({ length: gridSize }, (_, i) => String.fromCharCode(65 + i));
  const directionArrow: Record<Direction, string> = {
    UP: '▲',
    DOWN: '▼',
    LEFT: '◄',
    RIGHT: '►',
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 md:p-4 shadow-2xl select-none">
      {/* Column headers */}
      <div
        className="grid gap-1 mb-1"
        style={{ gridTemplateColumns: `28px repeat(${gridSize}, minmax(0, 1fr))` }}
      >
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
      <div className="space-y-1">
        {Array.from({ length: gridSize }, (_, y) => (
          <div
            key={y}
            className="grid gap-1 items-center"
            style={{ gridTemplateColumns: `28px repeat(${gridSize}, minmax(0, 1fr))` }}
          >
            <div className="text-right pr-1.5 text-[10px] md:text-xs font-mono font-bold text-slate-400">
              {y + 1}
            </div>

            {Array.from({ length: gridSize }, (__, x) => {
              const key = coordKey(x, y);
              const occupant = shipCellMap.get(key);
              const marker = markerMap.get(key);
              const moveDir = mode === 'MOVE' ? moveTargets.get(key) : undefined;
              const isGhost = placementPreviewCells.has(key);
              const isStorm =
                state.zone.enabled &&
                (x < state.zone.safeMin ||
                  y < state.zone.safeMin ||
                  x > state.zone.safeMax ||
                  y > state.zone.safeMax);
              const isNextStormRing =
                state.zone.enabled &&
                state.zone.shrinksAfterRound &&
                !isStorm &&
                (x === state.zone.safeMin ||
                  y === state.zone.safeMin ||
                  x === state.zone.safeMax ||
                  y === state.zone.safeMax);

              const isSelectedShipCell = occupant?.isMine && occupant.ship.id === selectedShipId;
              const canShootHere =
                state.phase === 'IN_PROGRESS' &&
                isMyTurn &&
                mode === 'SHOOT' &&
                !state.hasShotThisTurn &&
                !(occupant?.isMine && !occupant.ship.sunk);

              const isFreshMarker = marker && marker.round >= state.roundNumber - 1;

              let cellBg = 'bg-slate-950/90 hover:bg-slate-800/80 border-slate-800/90';
              if (isStorm) {
                cellBg = 'storm-pattern border-rose-500/40';
              } else if (isNextStormRing) {
                cellBg = 'bg-amber-950/30 border-amber-500/50 animate-pulse-slow';
              }

              if (moveDir) {
                cellBg =
                  'bg-emerald-500/25 hover:bg-emerald-400/40 border-emerald-400 ring-1 ring-emerald-400/60 cursor-pointer';
              } else if (isGhost) {
                cellBg = 'bg-cyan-400/30 border-cyan-300';
              } else if (canShootHere) {
                cellBg += ' hover:border-rose-400 hover:bg-rose-500/20 cursor-crosshair';
              }

              const shipColor = occupant?.owner?.color ?? '#22d3ee';

              return (
                <button
                  key={key}
                  type="button"
                  onMouseEnter={() => setHoverCell({ x, y })}
                  onMouseLeave={() => setHoverCell(null)}
                  onClick={() => handleCellClick(x, y)}
                  title={
                    marker
                      ? `${colLetters[x]}${y + 1} · Runde ${marker.round}: ${marker.shooterName} (${marker.outcome})`
                      : `${colLetters[x]}${y + 1}`
                  }
                  className={`relative aspect-square w-full rounded-md border flex items-center justify-center transition-all ${cellBg}`}
                >
                  {/* Ship segment */}
                  {occupant && (
                    <div
                      className={`absolute inset-0.5 rounded-sm flex items-center justify-center transition-transform ${
                        isSelectedShipCell ? 'ring-2 ring-white scale-[1.03]' : ''
                      } ${occupant.ship.sunk ? 'opacity-45 grayscale' : ''}`}
                      style={{
                        backgroundColor: occupant.damaged
                          ? '#dc2626'
                          : occupant.isMine
                            ? shipColor
                            : `${shipColor}cc`,
                        boxShadow:
                          occupant.isMine && !occupant.ship.sunk && !occupant.damaged
                            ? `0 0 10px ${shipColor}55`
                            : undefined,
                      }}
                    >
                      {occupant.damaged ? (
                        <span className="text-[11px] md:text-xs font-black text-amber-200 drop-shadow">
                          ✕
                        </span>
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-950/60" />
                      )}
                    </div>
                  )}

                  {/* Move arrow overlay */}
                  {moveDir && (
                    <span className="relative z-10 text-xs md:text-sm font-black text-emerald-200 drop-shadow">
                      {directionArrow[moveDir]}
                    </span>
                  )}

                  {/* Shot marker overlay (when not covered by own intact ship, or shown in corner) */}
                  {marker && !moveDir && (
                    <div
                      className={`relative z-10 flex flex-col items-center justify-center pointer-events-none ${
                        isFreshMarker ? 'opacity-100' : 'opacity-65'
                      }`}
                    >
                      {marker.outcome === 'MISS' && (
                        <span className="w-2.5 h-2.5 rounded-full border-2 border-sky-300/80 bg-sky-400/20" />
                      )}
                      {(marker.outcome === 'HIT' || marker.outcome === 'ALREADY_HIT') && !occupant && (
                        <span className="text-xs md:text-sm font-black text-orange-400 drop-shadow">
                          ✹
                        </span>
                      )}
                      {marker.outcome === 'SUNK' && !occupant && (
                        <span className="text-xs md:text-sm font-black text-rose-400 drop-shadow">
                          ☠
                        </span>
                      )}
                      {!occupant && (
                        <span className="text-[8px] leading-none font-mono text-slate-300/90 mt-0.5">
                          R{marker.round}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-cyan-400 inline-block" /> Eigene Schiffe
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-red-600 inline-block text-center text-[9px] leading-3 text-amber-200 font-bold">
            ✕
          </span>{' '}
          Beschädigt
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-sky-300 inline-block" /> Wasser
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="text-orange-400 font-bold">✹</span> Treffer (Runde)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="text-rose-400 font-bold">☠</span> Versenkt
        </span>
        {state.zone.enabled && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm storm-pattern border border-rose-500/50 inline-block" />{' '}
            Sturmzone
          </span>
        )}
      </div>
    </div>
  );
}
