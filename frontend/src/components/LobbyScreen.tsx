import { useEffect, useState } from 'react';
import { gameApi } from '../api/gameApi';
import type { GameSummaryDto, JoinGameResponse } from '../types/game';

interface LobbyScreenProps {
  initialName: string;
  onJoined: (res: JoinGameResponse, playerName: string) => void;
}

export function LobbyScreen({ initialName, onJoined }: LobbyScreenProps) {
  const [playerName, setPlayerName] = useState(initialName);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [gridSize, setGridSize] = useState(12);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [stormEnabled, setStormEnabled] = useState(true);
  const [openGames, setOpenGames] = useState<GameSummaryDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadGames = async () => {
      try {
        const list = await gameApi.listGames();
        if (active) {
          setOpenGames(list);
        }
      } catch {
        // Ignore transient poll errors on home screen
      }
    };
    void loadGames();
    const timer = window.setInterval(() => void loadGames(), 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setError('Bitte gib zuerst deinen Kapitänsnamen ein.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await gameApi.createGame({
        playerName: playerName.trim(),
        gridSize,
        maxPlayers,
        stormEnabled,
      });
      onJoined(res, playerName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Raum konnte nicht erstellt werden.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (code: string) => {
    if (!playerName.trim()) {
      setError('Bitte gib zuerst deinen Kapitänsnamen ein.');
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      setError('Bitte gib einen Raumcode ein.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await gameApi.joinGame(cleanCode, playerName.trim());
      onJoined(res, playerName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beitritt fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl space-y-6">
        <header className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold tracking-wider uppercase">
            Multiplayer Taktik-Arena
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white">
            Battleship <span className="text-cyan-400">Battle Royale</span>
          </h1>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm md:text-base">
            Mindestens 2 Spieler auf einem gemeinsamen Spielfeld. Bewegt nacheinander eure 3 Schiffe,
            weicht dem Sturm aus und versenkt die feindliche Flotte.
          </p>
        </header>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Dein Kapitänsname
          </label>
          <input
            type="text"
            maxLength={20}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="z. B. Kapitän Nemo"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
          />
          {error && (
            <div className="mt-3 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Room */}
          <form
            onSubmit={handleCreate}
            className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                Neues Gefecht erstellen
              </h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Spielfeld (Grid)
                  </label>
                  <select
                    value={gridSize}
                    onChange={(e) => setGridSize(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value={10}>10 × 10 (Kompakt)</option>
                    <option value={12}>12 × 12 (Standard)</option>
                    <option value={14}>14 × 14 (Groß)</option>
                    <option value={16}>16 × 16 (Riesig)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Max. Spieler
                  </label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Spieler
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 px-4 py-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-200">Battle-Royale-Sturm</div>
                  <div className="text-xs text-slate-400">
                    Schrumpfende Zone ab Runde 3 zwingt Schiffe ins Zentrum
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={stormEnabled}
                  onChange={(e) => setStormEnabled(e.target.checked)}
                  className="h-5 w-5 accent-cyan-400 rounded cursor-pointer"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold py-3 px-4 transition cursor-pointer"
            >
              {loading ? 'Erstelle Raum...' : 'Raum erstellen & Lobby öffnen'}
            </button>
          </form>

          {/* Join Room */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col space-y-5">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Einem Gefecht beitreten
            </h2>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={8}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Raumcode (z. B. A7K2P)"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm font-mono tracking-widest uppercase text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleJoin(roomCodeInput)}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold px-5 py-2.5 text-sm transition cursor-pointer"
              >
                Beitreten
              </button>
            </div>

            <div className="flex-1 flex flex-col min-h-[170px]">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                <span>Offene Räume</span>
                <span>{openGames.filter((g) => g.phase === 'LOBBY').length} verfügbar</span>
              </div>

              <div className="flex-1 space-y-2 max-h-52 overflow-y-auto pr-1">
                {openGames.filter((g) => g.phase === 'LOBBY').length === 0 ? (
                  <div className="h-full min-h-[120px] rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                    Noch keine offenen Lobbys vorhanden. Erstelle links einen Raum oder öffne einen zweiten Tab zum Testen!
                  </div>
                ) : (
                  openGames
                    .filter((g) => g.phase === 'LOBBY')
                    .map((g) => (
                      <div
                        key={g.roomCode}
                        className="flex items-center justify-between rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 hover:border-slate-700 transition"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-cyan-300 text-sm">{g.roomCode}</span>
                            <span className="text-xs text-slate-400">Host: {g.hostName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {g.gridSize}×{g.gridSize} · {g.playerCount}/{g.maxPlayers} Spieler ·{' '}
                            {g.stormEnabled ? 'Sturm An' : 'Sturm Aus'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={loading || g.playerCount >= g.maxPlayers}
                          onClick={() => void handleJoin(g.roomCode)}
                          className="rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-40 text-cyan-300 font-semibold text-xs px-3 py-1.5 transition cursor-pointer"
                        >
                          {g.playerCount >= g.maxPlayers ? 'Voll' : 'Beitreten'}
                        </button>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
