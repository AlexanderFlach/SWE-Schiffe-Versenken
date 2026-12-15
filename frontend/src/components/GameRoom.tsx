import { Wordmark } from './Boat';
import { useEffect, useState } from 'react';
import { gameApi } from '../api/gameApi';
import type { Direction, GameStateResponse, Orientation, ShipDto, TurnAction } from '../types/game';
import { mockMode } from '../api/mode';
import { Countdown, TurnPanel, type Draft } from './TurnPanel';
import { TurnPopup } from './TurnPhase';
import { BattleGrid } from './BattleGrid';
import { RoomSettings } from './RoomSettings';

interface GameRoomProps {
  roomCode: string;
  playerId: string;
  initialState: GameStateResponse;
  onLeave: () => void;
}

export function GameRoom({ roomCode, playerId, initialState, onLeave }: GameRoomProps) {
  const [state, setState] = useState<GameStateResponse>(initialState);
  const [selectedShipId, setSelectedShipId] = useState<string | null>(null);
  const [rotation, setRotation] = useState<{ id: string; orientation: Orientation } | null>(null);
  const [mode, setMode] = useState<'MOVE' | 'SHOOT'>('MOVE');
  const [banner, setBanner] = useState<{ text: string; tone: 'info' | 'hit' | 'error' } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const me = state.players.find((p) => p.id === playerId);
  const isHost = state.hostId === playerId;
  const inTurn = state.phase === 'IN_PROGRESS' || state.phase === 'PLAYER_TURN';
  const isMyTurn = inTurn && state.currentTurnPlayerId === playerId;
  const [selection, setSelection] = useState<{ revision: number; draft: Draft } | null>(null);
  const draft: Draft = selection && selection.revision === state.turn?.revision
    ? selection.draft : { orientation: 'HORIZONTAL' };
  const updateDraft = (value: Draft) => {
    if (state.turn) setSelection({ revision: state.turn.revision, draft: value });
  };

  const minimumPlayers = import.meta.env.DEV && state.maxPlayers === 2 ? 2 : 3;
  const hasMoved = state.myShips.some((ship) => ship.movedThisTurn);
  const canAct = isMyTurn && !state.hasShotThisTurn;
  function boardMode() {
    if (!canAct) return null;
    if (!state.turn) return hasMoved ? 'SHOOT' as const : mode;
    if (state.turn.step === 'MOVEMENT') return 'MOVE' as const;
    if (state.turn.step === 'SHOOTING' || draft.tool === 'SONAR_PING' || draft.tool === 'SHIELD') {
      return 'TARGET' as const;
    }
    return null;
  }
  const effectiveMode = boardMode();
  const activePlayer = inTurn ? state.players.find((p) => p.id === state.currentTurnPlayerId) : undefined;
  // The original server only exposes the local player's move / field selection controls.
  const turnStep = state.turn?.step ?? (effectiveMode === 'MOVE' ? 'MOVEMENT'
    : effectiveMode === 'SHOOT' ? 'SHOOTING' : undefined);

  const effectiveSelectedShipId =
    selectedShipId && state.myShips.some((s) => s.id === selectedShipId)
      ? selectedShipId
      : state.phase === 'PLACEMENT' && state.myShips.length > 0
        ? state.myShips[0].id
        : null;

  function turnHint() {
    if (!isMyTurn) return 'Warte auf deinen Zug.';
    if (state.hasShotThisTurn) {
      return busy ? 'Zug wird weitergegeben …' : 'Feld bestätigt. Gib den Zug weiter.';
    }
    return effectiveMode === 'MOVE'
      ? 'Bewege ein Boot um ein Feld oder wechsle direkt zur Feldwahl.'
      : 'Wähle ein Feld. Danach endet dein Zug automatisch.';
  }

  // Discard pending polls during actions so old turn flags cannot re-enable controls.
  useEffect(() => {
    if (busy) return;
    let pending = false;
    let active = true;
    const poll = async () => {
      if (pending) return;
      pending = true;
      try {
        const next = await gameApi.getState(roomCode, playerId);
        if (active) {
          setState(next);
        }
      } catch {
        // Keep last state on transient glitch
      } finally {
        pending = false;
      }
    };
    const timer = window.setInterval(() => void poll(), 750);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [roomCode, playerId, busy]);

  const runAction = async (fn: () => Promise<GameStateResponse>) => {
    if (busy) return;
    setBusy(true);
    setBanner(null);
    try {
      setState(await fn());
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
    setRotation(null);
  };

  const play = (action: TurnAction) => {
    const turn = state.turn;
    if (turn && isMyTurn) {
      void runAction(() => gameApi.play(roomCode, playerId, turn.revision, action));
    }
  };

  const handleMoveShip = (shipId: string, direction: Direction) => {
    if (effectiveMode !== 'MOVE') return;
    if (state.turn) return play({ kind: 'MOVE', shipId, direction });
    void runAction(() => gameApi.moveShip(roomCode, playerId, shipId, direction));
  };

  const handlePlaceShip = (shipId: string, x: number, y: number, orientation: Orientation) => {
    void runAction(() => gameApi.placeShip(roomCode, playerId, shipId, x, y, orientation));
  };

  const handleShoot = (x: number, y: number) => {
    if (effectiveMode === 'TARGET') return updateDraft({ ...draft, target: { x, y } });
    if (effectiveMode !== 'SHOOT') return;
    void runAction(async () => {
      const res = await gameApi.shoot(roomCode, playerId, x, y);
      setMode('MOVE');
      setBanner({
        text: res.message,
        tone: res.outcome === 'HIT' || res.outcome === 'SUNK' ? 'hit' : 'info',
      });

      // The prototype requires an explicit handoff. Keep the confirmed shot even if it fails.
      const next = res.state;
      if (next.phase === 'IN_PROGRESS' && next.currentTurnPlayerId === playerId && next.hasShotThisTurn) {
        setState(next);
        return gameApi.endTurn(roomCode, playerId);
      }
      return next;
    });
  };

  const selectedShip: ShipDto | undefined = state.myShips.find(
    (s) => s.id === effectiveSelectedShipId,
  );

  const placementOrientation = rotation && rotation.id === selectedShip?.id
    ? rotation.orientation : selectedShip?.orientation ?? 'HORIZONTAL';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 md:p-4">
      <div role="status" aria-atomic="true">
        {/* A new round, player or phase replays the popup. Polls and extra selections do not. */}
        {activePlayer && !state.hasShotThisTurn && (
          <TurnPopup
            key={`${state.roundNumber}-${activePlayer.id}-${turnStep}`}
            player={activePlayer} mine={isMyTurn} step={turnStep} round={state.roundNumber}
          />
        )}
      </div>
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Top Bar */}
        <header className="game-header bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-lg font-extrabold text-white">
              <Wordmark />
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs text-cyan-300">
              Raum: {state.roomCode}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200">
              {state.gridSize}×{state.gridSize}
            </span>
            {mockMode && <span className="mock-tag">Testserver</span>}
            {state.deadline && state.phase !== 'ROUND_END_EVENTS' && <Countdown deadline={state.deadline} />}
            {inTurn && (
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-xs font-semibold text-indigo-200">
                Runde {state.roundNumber}
              </span>
            )}
            {state.zone.enabled && inTurn && (
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  state.zone.shrinksAfterRound
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-200 animate-pulse'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {state.zone.shrinksAfterRound
                  ? '⚠ Sturm schrumpft nach dieser Runde!'
                  : state.zone.bounds
                    ? `Sichere Zone: ${state.zone.bounds.right - state.zone.bounds.left + 1} × ${state.zone.bounds.bottom - state.zone.bounds.top + 1}`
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
                    mit deinen Mitspielern. Start ab {minimumPlayers} Spielern.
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
                  {isHost && state.maxPlayers < minimumPlayers
                    ? 'Erhöhe die maximale Spielerzahl auf mindestens 3.'
                    : 'Alle platzieren ihre Boote gleichzeitig und verdeckt.'}
                </div>
                {isHost ? (
                  <button
                    type="button"
                    disabled={busy || state.players.length < minimumPlayers}
                    onClick={() => void runAction(() => gameApi.startPlacement(roomCode, playerId))}
                    className="rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold px-6 py-3 text-sm transition cursor-pointer"
                  >
                    {state.players.length < minimumPlayers
                      ? `Warte auf ${minimumPlayers} Spieler …`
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
              {isHost ? (
                <RoomSettings
                  value={{
                    gridSize: state.gridSize,
                    maxPlayers: state.maxPlayers,
                    stormEnabled: state.zone.enabled,
                  }}
                  playerCount={state.players.length}
                  disabled={busy}
                  onChange={(settings) =>
                    void runAction(() => gameApi.updateSettings(roomCode, playerId, settings))
                  }
                />
              ) : (
                <p className="text-sm text-slate-300">
                  {state.gridSize} × {state.gridSize} · Max. {state.maxPlayers} Spieler · Sturm {state.zone.enabled ? 'an' : 'aus'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Placement / In Progress / Finished */}
        {state.phase !== 'LOBBY' && (
          <div className="play-layout">
            <div className="play-controls space-y-3">
              {/* Status Banner */}
              {state.phase === 'PLACEMENT' && (
                <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-cyan-300 text-sm">
                      Boote verdeckt platzieren
                    </div>
                    <div className="text-xs text-slate-300">
                      Wähle ein Boot und ein Startfeld oder nutze „Zufällig“.{' '}
                      {mockMode ? 'Überlappungen mit anderen Flotten werden beim Start aufgelöst.'
                        : 'Wenn alle bereit sind, beginnt das Spiel.'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => selectedShip && setRotation({
                        id: selectedShip.id,
                        orientation: placementOrientation === 'HORIZONTAL' ? 'VERTICAL' : 'HORIZONTAL',
                      })}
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
              )}

              {state.turn && state.equipment && activePlayer && (
                <TurnPanel state={state} turn={state.turn} player={activePlayer} mine={isMyTurn} busy={busy}
                  draft={draft} update={updateDraft} play={play} />
              )}
              {state.phase === 'ROUND_END_EVENTS' && (
                <div role="status" className="turn-panel">Runde {state.roundNumber} beendet · Nächste Runde startet …</div>
              )}
              {state.notice && (
                <p role="status" className="text-sm font-bold text-amber-200">{state.notice}</p>
              )}
              {state.phase === 'IN_PROGRESS' && (
                <div
                  className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-3 ${
                    isMyTurn
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div>
                    <div
                      className={`font-bold text-sm md:text-base ${
                        isMyTurn ? 'text-emerald-300' : 'text-slate-200'
                      }`}
                    >
                      {isMyTurn ? 'Dein Zug' : `Am Zug: ${state.currentTurnPlayerName ?? '–'}`}
                    </div>
                    <div className="text-xs text-slate-300" role="status">
                      {turnHint()}
                    </div>
                  </div>

                  {canAct && (
                    <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
                      <button
                        type="button"
                        disabled={busy || hasMoved}
                        aria-pressed={effectiveMode === 'MOVE'}
                        onClick={() => setMode('MOVE')}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 aria-pressed:bg-emerald-500 aria-pressed:text-slate-950 disabled:opacity-60 cursor-pointer"
                      >
                        {hasMoved ? 'Bewegt ✓' : 'Bewegen'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={effectiveMode === 'SHOOT'}
                        onClick={() => setMode('SHOOT')}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 aria-pressed:bg-cyan-400 aria-pressed:text-slate-950 cursor-pointer"
                      >
                        Feld wählen
                      </button>
                    </div>
                  )}
                  {isMyTurn && state.hasShotThisTurn && !busy && (
                    <button
                      type="button"
                      onClick={() => void runAction(() => gameApi.endTurn(roomCode, playerId))}
                      className="rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold px-4 py-2 text-xs cursor-pointer"
                    >
                      Zug weitergeben
                    </button>
                  )}
                </div>
              )}

              {state.phase === 'FINISHED' && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider font-bold text-amber-300">
                      Spiel beendet
                    </div>
                    <div className="text-xl font-extrabold text-white">
                      🏆 {state.winnerName ?? 'Unbekannt'} gewinnt!
                    </div>
                    <div className="text-xs text-slate-300">
                      Jetzt sind alle Boote sichtbar.
                    </div>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => gameApi.rematch(roomCode, playerId))}
                      className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-5 py-2.5 text-sm transition cursor-pointer"
                    >
                      Neue Runde (Lobby)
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
            </div>

            <div className="play-board">
              <BattleGrid
                state={state}
                myPlayerId={playerId}
                busy={busy}
                mode={effectiveMode}
                draft={draft}
                selectedShipId={effectiveSelectedShipId}
                placementOrientation={placementOrientation}
                onSelectShip={handleSelectShip}
                onMoveShip={handleMoveShip}
                onPlaceShip={handlePlaceShip}
                onTarget={handleShoot}
              />
            </div>

            {/* Right Sidebar: Fleet + Players + Combat Log */}
            <div className="play-info space-y-4">
              {state.phase === 'FINISHED' && state.players.every((p) => p.rank) && (
                <section className="turn-panel">
                  <h3 className="font-bold text-base text-amber-200">Platzierungen</h3>
                  <ol>{[...state.players].sort((a, b) => a.rank! - b.rank!).map((p) =>
                    <li key={p.id} className="py-1">{p.rank}. {p.name} {p.id === playerId && '(Du)'}</li>)}</ol>
                </section>
              )}
              {/* Fleet Control */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                    Deine Boote
                  </h3>
                  <span className="text-xs text-slate-400">
                    {state.myShips.filter((s) => !s.sunk).length}/{state.myShips.length} aktiv
                  </span>
                </div>

                <div className="space-y-2">
                  {state.myShips.map((ship) => {
                    const isSelected = ship.id === effectiveSelectedShipId;
                    return (
                      <button
                        type="button"
                        key={ship.id}
                        disabled={busy || (state.phase !== 'PLACEMENT' && effectiveMode !== 'MOVE') || ship.sunk}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectShip(ship.id)}
                        className={`block w-full text-left rounded-xl border p-3 transition enabled:cursor-pointer ${
                          ship.sunk
                            ? 'bg-slate-950/50 border-slate-800/60 opacity-50'
                            : isSelected
                              ? 'bg-slate-800/90 border-cyan-400'
                              : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2.5">
                            <span className="font-bold text-sm text-white">{ship.name}</span>
                            <span className="flex gap-1">
                              {ship.damaged.map((dmg, idx) => (
                                <span
                                  key={idx}
                                  className={`w-3 h-3 rounded-full ${
                                    dmg ? 'border border-dashed border-slate-400' : 'bg-cyan-400'
                                  }`}
                                />
                              ))}
                            </span>
                          </span>

                          <span className="text-xs text-slate-300">
                            {ship.sunk ? 'Ausgeschieden'
                              : isMyTurn && ship.movedThisTurn ? (state.bounce?.shipId === ship.id ? 'Abgeprallt' : 'Bewegt ✓')
                              : `${ship.damaged.filter((d) => !d).length}/${ship.length} intakt`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {state.equipment && state.phase !== 'FINISHED' && (
                  <div className="text-xs text-slate-300 space-y-2">
                    <div className="flex flex-wrap gap-3 font-semibold text-cyan-200">
                      <span>Sonar ×{state.equipment.inventory.SONAR_PING}</span>
                      <span>Schutzboje ×{state.equipment.inventory.SHIELD}</span>
                      <span>Salve ×{state.equipment.inventory.SALVO}</span>
                    </div>
                    <p>Der Späher zeigt direkt benachbarte Boote als Rauten an.</p>
                    {state.equipment.shields.map((shield, i) =>
                      <p key={i}>Aktive Schutzboje · {shield.remaining} von 2 übrig</p>)}
                  </div>
                )}
                {effectiveMode === 'MOVE' && selectedShip && !selectedShip.sunk && (
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-300">
                      <div className="font-semibold text-white">{selectedShip.name} steuern</div>
                      <div className="text-slate-400">
                        Wähle ein grünes Feld oder nutze die Pfeile.
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 w-24 shrink-0">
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
                      inTurn && state.currentTurnPlayerId === p.id;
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
                        <div className="flex flex-wrap gap-2 items-center justify-between text-xs">
                          <div className="flex items-center gap-2 font-semibold text-white">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className={p.eliminated ? 'line-through text-slate-400' : ''}>
                              {p.name}{p.bot && ' · Bot'}{p.status === 'DISCONNECTED' && ' · Offline'}
                            </span>
                            {p.id === playerId && (
                              <span className="text-[10px] text-cyan-300">(Du)</span>
                            )}
                            {activeTurn && (
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-bold">
                                AM ZUG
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
                              ? 'Ausgeschieden'
                              : `${p.aliveShips}/${p.totalShips} Boote`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Combat Log */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                  Spielverlauf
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
                        {/* Legacy storm messages name boats even before they are out (§1). */}
                        {entry.type === 'STORM' && entry.message.endsWith(' erleidet Sturmschaden!')
                          ? 'Ein Boot ist in den Sturm geraten.'
                          : entry.message}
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
