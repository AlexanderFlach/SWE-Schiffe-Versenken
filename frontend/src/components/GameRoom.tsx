import { useCallback, useEffect, useRef, useState } from 'react';
import { gameApi } from '../api/gameApi';
import type { Direction, GameStateResponse, Orientation, ShipDto } from '../types/game';
import { BattleGrid } from './BattleGrid';

function formatCountdown(seconds: number, durationSeconds: number | null): string {
  if (durationSeconds !== null && durationSeconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
  return `${seconds}s`;
}

interface GameRoomProps {
  roomCode: string;
  playerId: string;
  initialState: GameStateResponse;
  onLeave: () => void;
}

export function GameRoom({ roomCode, playerId, initialState, onLeave }: GameRoomProps) {
  const [state, setState] = useState<GameStateResponse>(initialState);
  const [timerAnchor, setTimerAnchor] = useState<{
    deadlineMs: number;
    durationSeconds: number;
  } | null>(() =>
    initialState.timerRemainingMs !== null && initialState.timerDurationSeconds !== null
      ? {
          deadlineMs: Date.now() + initialState.timerRemainingMs,
          durationSeconds: initialState.timerDurationSeconds,
        }
      : null,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiryPolledDeadlineRef = useRef<number | null>(null);
  const lastSeenPlacementNoticeIdRef = useRef<number | null>(
    initialState.placementNotice?.id ?? null,
  );
  const [selectedShipId, setSelectedShipId] = useState<string | null>(null);
  const [placementOrientation, setPlacementOrientation] = useState<Orientation>('HORIZONTAL');
  const [mode, setMode] = useState<'MOVE' | 'SHOOT'>('MOVE');
  const [banner, setBanner] = useState<{ text: string; tone: 'info' | 'hit' | 'error' } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const me = state.players.find((p) => p.id === playerId);
  const isHost = state.hostId === playerId;
  const isMyTurn = state.phase === 'IN_PROGRESS' && state.currentTurnPlayerId === playerId;

  const effectiveSelectedShipId =
    selectedShipId && state.myShips.some((s) => s.id === selectedShipId)
      ? selectedShipId
      : state.phase === 'PLACEMENT' && state.myShips.length > 0
        ? state.myShips[0].id
        : null;

  const effectiveMode: 'MOVE' | 'SHOOT' =
    state.phase === 'IN_PROGRESS' &&
    isMyTurn &&
    !state.hasShotThisTurn &&
    state.myShips.every((s) => s.sunk || s.movedThisTurn)
      ? 'SHOOT'
      : mode;

  const applyState = useCallback((next: GameStateResponse) => {
    setState(next);
    if (next.timerRemainingMs !== null && next.timerDurationSeconds !== null) {
      const now = Date.now();
      setNowMs(now);
      setTimerAnchor({
        deadlineMs: now + next.timerRemainingMs,
        durationSeconds: next.timerDurationSeconds,
      });
    } else {
      setTimerAnchor(null);
    }
    if (next.placementNotice === null) {
      lastSeenPlacementNoticeIdRef.current = null;
    } else if (next.placementNotice.id !== lastSeenPlacementNoticeIdRef.current) {
      lastSeenPlacementNoticeIdRef.current = next.placementNotice.id;
      setBanner({ text: next.placementNotice.message, tone: 'error' });
    }
  }, []);

  // Poll game state every 750ms
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const next = await gameApi.getState(roomCode, playerId);
        if (active) {
          applyState(next);
        }
      } catch {
        // Keep last state on transient glitch
      }
    };
    const timer = window.setInterval(() => void poll(), 750);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [roomCode, playerId, applyState]);

  // Smooth local countdown synced to server-provided remaining milliseconds
  useEffect(() => {
    if (!timerAnchor) {
      return;
    }
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => {
      window.clearInterval(tick);
    };
  }, [timerAnchor]);

  const remainingMs = timerAnchor ? Math.max(0, timerAnchor.deadlineMs - nowMs) : null;
  const remainingSeconds = remainingMs !== null ? Math.ceil(remainingMs / 1000) : null;
  const timerDurationSeconds = timerAnchor?.durationSeconds ?? null;
  const timerProgressPct =
    remainingMs !== null && timerDurationSeconds
      ? Math.max(0, Math.min(100, (remainingMs / (timerDurationSeconds * 1000)) * 100))
      : 0;
  const isTimerUrgent = remainingSeconds !== null && remainingSeconds <= 5;
  const isTimerWarning =
    remainingSeconds !== null &&
    !isTimerUrgent &&
    remainingSeconds <= (timerDurationSeconds !== null && timerDurationSeconds >= 60 ? 15 : 10);

  // Trigger one immediate poll when local countdown hits 0 so phase/turn snaps over quickly
  useEffect(() => {
    if (!timerAnchor || remainingMs === null || remainingMs > 0) {
      return;
    }
    if (expiryPolledDeadlineRef.current === timerAnchor.deadlineMs) {
      return;
    }
    expiryPolledDeadlineRef.current = timerAnchor.deadlineMs;
    let active = true;
    void gameApi
      .getState(roomCode, playerId)
      .then((next) => {
        if (active) {
          applyState(next);
        }
      })
      .catch(() => {
        // Regular polling will retry
      });
    return () => {
      active = false;
    };
  }, [timerAnchor, remainingMs, roomCode, playerId, applyState]);

  const runAction = async (fn: () => Promise<GameStateResponse>, successText?: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const next = await fn();
      applyState(next);
      if (successText) {
        setBanner({ text: successText, tone: 'info' });
      }
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Aktion fehlgeschlagen.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSelectShip = (shipId: string | null) => {
    setSelectedShipId(shipId);
    if (shipId) {
      const ship = state.myShips.find((s) => s.id === shipId);
      if (ship) {
        setPlacementOrientation(ship.orientation);
      }
      if (state.phase === 'IN_PROGRESS') {
        setMode('MOVE');
      }
    }
  };

  const handleMoveShip = (shipId: string, direction: Direction) => {
    void runAction(() => gameApi.moveShip(roomCode, playerId, shipId, direction));
  };

  const handleRotateShip = (shipId: string) => {
    void runAction(() => gameApi.rotateShip(roomCode, playerId, shipId));
  };

  const handlePlaceShip = (shipId: string, x: number, y: number, orientation: Orientation) => {
    void runAction(() => gameApi.placeShip(roomCode, playerId, shipId, x, y, orientation));
  };

  const handleShoot = async (x: number, y: number) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await gameApi.shoot(roomCode, playerId, x, y);
      applyState(res.state);
      setBanner({
        text: res.message,
        tone: res.outcome === 'HIT' || res.outcome === 'SUNK' ? 'hit' : 'info',
      });
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Schuss fehlgeschlagen.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const selectedShip: ShipDto | undefined = state.myShips.find(
    (s) => s.id === effectiveSelectedShipId,
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 md:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Top Bar */}
        <header className="bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-lg font-extrabold text-white">
              Battleship <span className="text-cyan-400">Royale</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs text-cyan-300">
              Raum: {state.roomCode}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200">
              {state.gridSize}×{state.gridSize}
            </span>
            {state.phase === 'IN_PROGRESS' && (
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-xs font-semibold text-indigo-200">
                Runde {state.roundNumber}
              </span>
            )}
            {state.zone.enabled && state.phase === 'IN_PROGRESS' && (
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  state.zone.shrinksAfterRound
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-200 animate-pulse'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {state.zone.shrinksAfterRound
                  ? '⚠ Sturm schrumpft nach dieser Runde!'
                  : `Sturm-Insel: ${state.zone.safeMax - state.zone.safeMin + 1}×${state.zone.safeMax - state.zone.safeMin + 1}`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {me && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: me.color }} />
                {me.name}
              </div>
            )}
            <button
              type="button"
              onClick={onLeave}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              Verlassen
            </button>
          </div>
        </header>

        {/* Lobby Phase */}
        {state.phase === 'LOBBY' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-2xl font-bold text-white">Wartelobby</h2>
                  <p className="text-sm text-slate-400">
                    Teile den Code <span className="font-mono text-cyan-300 font-bold">{state.roomCode}</span>{' '}
                    mit deinen Mitspielern (min. 2 Spieler).
                  </p>
                </div>
                <div className="text-sm font-semibold text-slate-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
                  {state.players.length} / {state.maxPlayers} Spieler
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {state.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-slate-950 border border-slate-800 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="font-semibold text-white">
                        {p.name} {p.id === playerId && '(Du)'}
                      </span>
                    </div>
                    {p.host && (
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                        Host
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {banner && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm border ${
                    banner.tone === 'error'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  }`}
                >
                  {banner.text}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
                <div className="text-xs text-slate-400">
                  Jeder Spieler erhält 3 Schiffe (Flugzeugträger 5, Kreuzer 3, Aufklärungsboot 2) auf einem gemeinsamen Grid.
                </div>
                {isHost ? (
                  <button
                    type="button"
                    disabled={busy || state.players.length < 2}
                    onClick={() => void runAction(() => gameApi.startPlacement(roomCode, playerId))}
                    className="rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold px-6 py-3 text-sm transition cursor-pointer"
                  >
                    {state.players.length < 2
                      ? 'Warte auf min. 2. Spieler...'
                      : 'Flottenaufstellung starten →'}
                  </button>
                ) : (
                  <div className="text-sm text-amber-300 font-medium">
                    Warte darauf, dass der Host das Spiel startet...
                  </div>
                )}
              </div>
            </div>

            {/* Settings Panel */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-bold text-white">Arena-Einstellungen</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between items-center py-2 border-b border-slate-800">
                  <span className="text-slate-400">Spielfeldgröße</span>
                  {isHost ? (
                    <select
                      value={state.gridSize}
                      onChange={(e) =>
                        void runAction(() =>
                          gameApi.updateSettings(roomCode, playerId, {
                            gridSize: Number(e.target.value),
                            maxPlayers: state.maxPlayers,
                            stormEnabled: state.zone.enabled,
                          }),
                        )
                      }
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-white"
                    >
                      {[10, 12, 14, 16].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}×{sz}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-semibold text-white">
                      {state.gridSize}×{state.gridSize}
                    </span>
                  )}
                </div>

                <div className="flex justify-between items-center py-2 border-b border-slate-800">
                  <span className="text-slate-400">Max. Spieler</span>
                  {isHost ? (
                    <select
                      value={state.maxPlayers}
                      onChange={(e) =>
                        void runAction(() =>
                          gameApi.updateSettings(roomCode, playerId, {
                            gridSize: state.gridSize,
                            maxPlayers: Number(e.target.value),
                            stormEnabled: state.zone.enabled,
                          }),
                        )
                      }
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-white"
                    >
                      {[2, 3, 4, 5, 6]
                        .filter((n) => n >= state.players.length)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                    </select>
                  ) : (
                    <span className="font-semibold text-white">{state.maxPlayers}</span>
                  )}
                </div>

                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-400">Battle-Royale-Sturm</span>
                  {isHost ? (
                    <input
                      type="checkbox"
                      checked={state.zone.enabled}
                      onChange={(e) =>
                        void runAction(() =>
                          gameApi.updateSettings(roomCode, playerId, {
                            gridSize: state.gridSize,
                            maxPlayers: state.maxPlayers,
                            stormEnabled: e.target.checked,
                          }),
                        )
                      }
                      className="h-4 w-4 accent-cyan-400 cursor-pointer"
                    />
                  ) : (
                    <span className="font-semibold text-white">
                      {state.zone.enabled ? 'Aktiv' : 'Aus'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Placement / In Progress / Finished */}
        {state.phase !== 'LOBBY' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left/Main Grid */}
            <div className="lg:col-span-7 xl:col-span-7 space-y-3">
              {/* Status Banner */}
              {state.phase === 'PLACEMENT' && (
                <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 overflow-hidden">
                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-cyan-300 text-sm">
                        Flottenaufstellung (Alle auf demselben Feld!)
                      </div>
                      <div className="text-xs text-slate-300">
                        Klicke ein Schiff an und wähle ein Zielfeld, oder nutze „Zufällig“ und klicke auf Bereit.
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {remainingSeconds !== null && (
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums ${
                            isTimerUrgent
                              ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                              : isTimerWarning
                                ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                                : 'bg-slate-950/80 border-cyan-400/50 text-cyan-200'
                          }`}
                          title="Verbleibende Zeit für die Flottenaufstellung"
                        >
                          <span>⏱</span>
                          <span>{formatCountdown(remainingSeconds, timerDurationSeconds)}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPlacementOrientation((o) =>
                            o === 'HORIZONTAL' ? 'VERTICAL' : 'HORIZONTAL',
                          )
                        }
                        className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Ausrichtung: {placementOrientation === 'HORIZONTAL' ? 'Horizontal →' : 'Vertikal ↓'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(() => gameApi.randomizePlacement(roomCode, playerId))
                        }
                        className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-300 cursor-pointer"
                      >
                        Zufällig
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(() =>
                            gameApi.setReady(roomCode, playerId, !(me?.ready ?? false)),
                          )
                        }
                        className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                          me?.ready
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                        }`}
                      >
                        {me?.ready ? 'Bereit ✓' : 'Bereit melden'}
                      </button>
                    </div>
                  </div>
                  {remainingSeconds !== null && (
                    <div className="h-1 bg-slate-950/60 w-full">
                      <div
                        className={`h-full transition-all duration-200 ease-linear ${
                          isTimerUrgent
                            ? 'bg-rose-400'
                            : isTimerWarning
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                        }`}
                        style={{ width: `${timerProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {state.phase === 'IN_PROGRESS' && (
                <div
                  className={`rounded-2xl border overflow-hidden ${
                    isMyTurn
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div
                        className={`font-bold text-sm md:text-base ${
                          isMyTurn ? 'text-emerald-300' : 'text-slate-200'
                        }`}
                      >
                        {isMyTurn
                          ? 'DEIN ZUG! Bewege bis zu 3 Schiffe & feuere 1×'
                          : `Am Zug: ${state.currentTurnPlayerName ?? '-'}`}
                      </div>
                      <div className="text-xs text-slate-400">
                        {isMyTurn
                          ? state.hasShotThisTurn
                            ? 'Schuss abgegeben ✓ – Du kannst noch Schiffe bewegen oder den Zug beenden.'
                            : 'Schiffe einzeln auswählen zum Bewegen oder in den Schieß-Modus wechseln.'
                          : 'Warte auf die Aktion des aktiven Spielers...'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {remainingSeconds !== null && (
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
                            isTimerUrgent
                              ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                              : isTimerWarning
                                ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                                : isMyTurn
                                  ? 'bg-slate-950/80 border-emerald-400/60 text-emerald-200'
                                  : 'bg-slate-950/80 border-slate-700 text-slate-200'
                          }`}
                          title={isMyTurn ? 'Deine verbleibende Zugzeit' : 'Verbleibende Zugzeit des aktiven Spielers'}
                        >
                          <span>⏱</span>
                          <span>{formatCountdown(remainingSeconds, timerDurationSeconds)}</span>
                        </div>
                      )}

                      {isMyTurn && (
                        <>
                          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
                            <button
                              type="button"
                              onClick={() => setMode('MOVE')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                effectiveMode === 'MOVE'
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              Bewegen
                            </button>
                            <button
                              type="button"
                              disabled={state.hasShotThisTurn}
                              onClick={() => setMode('SHOOT')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-40 ${
                                effectiveMode === 'SHOOT'
                                  ? 'bg-rose-500 text-white'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {state.hasShotThisTurn ? 'Geschossen ✓' : 'Schießen'}
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={busy || !state.hasShotThisTurn}
                            onClick={() => void runAction(() => gameApi.endTurn(roomCode, playerId))}
                            className="rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-35 text-slate-950 font-bold px-4 py-2 text-xs transition cursor-pointer"
                          >
                            Zug beenden →
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {remainingSeconds !== null && (
                    <div className="h-1 bg-slate-950/60 w-full">
                      <div
                        className={`h-full transition-all duration-200 ease-linear ${
                          isTimerUrgent
                            ? 'bg-rose-400'
                            : isTimerWarning
                              ? 'bg-amber-400'
                              : isMyTurn
                                ? 'bg-emerald-400'
                                : 'bg-cyan-400'
                        }`}
                        style={{ width: `${timerProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {state.phase === 'FINISHED' && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider font-bold text-amber-300">
                      Battle Royale Beendet
                    </div>
                    <div className="text-xl font-extrabold text-white">
                      🏆 {state.winnerName ?? 'Unbekannt'} gewinnt die Seeschlacht!
                    </div>
                    <div className="text-xs text-slate-300">
                      Alle Schiffe auf dem Spielfeld sind jetzt aufgedeckt.
                    </div>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => gameApi.rematch(roomCode, playerId))}
                      className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-5 py-2.5 text-sm transition cursor-pointer"
                    >
                      Neues Gefecht (Lobby)
                    </button>
                  )}
                </div>
              )}

              {banner && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm border font-medium ${
                    banner.tone === 'error'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : banner.tone === 'hit'
                        ? 'bg-orange-500/20 border-orange-400/50 text-orange-200'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  {banner.text}
                </div>
              )}

              <BattleGrid
                state={state}
                myPlayerId={playerId}
                isMyTurn={isMyTurn}
                mode={effectiveMode}
                selectedShipId={effectiveSelectedShipId}
                placementOrientation={placementOrientation}
                onSelectShip={handleSelectShip}
                onMoveShip={handleMoveShip}
                onPlaceShip={handlePlaceShip}
                onShoot={(x, y) => void handleShoot(x, y)}
              />
            </div>

            {/* Right Sidebar: My 3 Ships + Players + Combat Log */}
            <div className="lg:col-span-5 xl:col-span-5 space-y-4">
              {/* My 3 Ships Control */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                    Deine 3 Schiffe
                  </h3>
                  <span className="text-xs text-slate-400">
                    {state.myShips.filter((s) => !s.sunk).length}/3 aktiv
                  </span>
                </div>

                <div className="space-y-2">
                  {state.myShips.map((ship) => {
                    const isSelected = ship.id === effectiveSelectedShipId;
                    return (
                      <div
                        key={ship.id}
                        onClick={() => handleSelectShip(ship.id)}
                        className={`rounded-xl border p-3 transition cursor-pointer ${
                          ship.sunk
                            ? 'bg-slate-950/50 border-slate-800/60 opacity-50'
                            : isSelected
                              ? 'bg-slate-800/90 border-cyan-400'
                              : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-bold text-sm text-white">{ship.name}</span>
                            <div className="flex gap-1">
                              {ship.damaged.map((dmg, idx) => (
                                <span
                                  key={idx}
                                  className={`w-3 h-3 rounded-sm ${
                                    dmg ? 'bg-red-500' : 'bg-cyan-400'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                              ship.sunk
                                ? 'bg-rose-500/20 text-rose-300'
                                : ship.movedThisTurn
                                  ? 'bg-slate-800 text-slate-400'
                                  : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {ship.sunk
                              ? 'Versenkt'
                              : ship.movedThisTurn
                                ? 'Bewegt ✓'
                                : 'Bewegung frei'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* D-Pad Movement Controls for selected ship */}
                {state.phase === 'IN_PROGRESS' &&
                  isMyTurn &&
                  selectedShip &&
                  !selectedShip.sunk &&
                  !selectedShip.movedThisTurn && (
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-300">
                        <div className="font-semibold text-white">{selectedShip.name} steuern</div>
                        <div className="text-slate-400">
                          Klicke ein grünes Feld im Grid oder nutze die Tasten:
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="grid grid-cols-3 gap-1 w-24">
                          <div />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMoveShip(selectedShip.id, 'UP')}
                            className="h-7 rounded bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            ▲
                          </button>
                          <div />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMoveShip(selectedShip.id, 'LEFT')}
                            className="h-7 rounded bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            ◄
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMoveShip(selectedShip.id, 'DOWN')}
                            className="h-7 rounded bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMoveShip(selectedShip.id, 'RIGHT')}
                            className="h-7 rounded bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            ►
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRotateShip(selectedShip.id)}
                          title="Schiff um 90° drehen"
                          className="h-14 px-2.5 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          ↻ 90°
                        </button>
                      </div>
                    </div>
                  )}
              </div>

              {/* Players Roster */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                  Spieler ({state.players.filter((p) => !p.eliminated).length}/{state.players.length} aktiv)
                </h3>
                <div className="space-y-2">
                  {state.players.map((p) => {
                    const activeTurn =
                      state.phase === 'IN_PROGRESS' && state.currentTurnPlayerId === p.id;
                    const hpPct = p.maxHp > 0 ? Math.round((p.totalHp / p.maxHp) * 100) : 0;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl border px-3 py-2.5 ${
                          p.eliminated
                            ? 'bg-slate-950/40 border-slate-800/50 opacity-55'
                            : activeTurn
                              ? 'bg-slate-800/80 border-emerald-400/70'
                              : 'bg-slate-950/70 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <div className="flex items-center gap-2 font-semibold text-white">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className={p.eliminated ? 'line-through text-slate-400' : ''}>
                              {p.name}
                            </span>
                            {p.id === playerId && (
                              <span className="text-[10px] text-cyan-300">(Du)</span>
                            )}
                            {activeTurn && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold tabular-nums ${
                                  isTimerUrgent
                                    ? 'bg-rose-500/25 text-rose-300'
                                    : isTimerWarning
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                AM ZUG
                                {remainingSeconds !== null
                                  ? ` · ${formatCountdown(remainingSeconds, timerDurationSeconds)}`
                                  : ''}
                              </span>
                            )}
                            {state.phase === 'PLACEMENT' && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  p.ready
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {p.ready ? 'Bereit' : 'Platziert...'}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-400">
                            {p.eliminated
                              ? 'Eliminiert'
                              : `${p.aliveShips}/3 Schiffe · ${p.kills} Kills`}
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${hpPct}%`, backgroundColor: p.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Combat Log */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                  Gefechtsprotokoll
                </h3>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1 text-xs">
                  {[...state.combatLog].reverse().map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg bg-slate-950/70 border border-slate-800/80 px-2.5 py-1.5 flex gap-2"
                    >
                      <span className="font-mono text-slate-500 shrink-0">R{entry.round}</span>
                      <span
                        className={
                          entry.type === 'SUNK' || entry.type === 'STORM'
                            ? 'text-rose-300'
                            : entry.type === 'HIT'
                              ? 'text-orange-300'
                              : entry.type === 'VICTORY'
                                ? 'text-amber-300 font-bold'
                                : 'text-slate-300'
                        }
                      >
                        {entry.message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
