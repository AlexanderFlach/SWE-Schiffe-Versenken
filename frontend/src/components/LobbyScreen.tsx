import { Wordmark } from './Boat';
import { mockMode } from '../api/mode';
import { useEffect, useState } from 'react';
import { RoomSettings } from './RoomSettings';
import { gameApi } from '../api/gameApi';
import type { GameSummaryDto, JoinGameResponse } from '../types/game';

interface LobbyScreenProps {
  initialName: string;
  onJoined: (res: JoinGameResponse, playerName: string) => void;
}

export function LobbyScreen({ initialName, onJoined }: LobbyScreenProps) {
  const [playerName, setPlayerName] = useState(initialName);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [settings, setSettings] = useState({ gridSize: 14, maxPlayers: 4, stormEnabled: true });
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

  const name = playerName.trim();
  const validName = name.length >= 2 && name.length <= 16;

  const handleCreate = async (practice = false) => {
    const player = practice && !name ? 'Nemo' : name;
    if (player.length < 2 || player.length > 16) {
      setError('Dein Name muss 2 bis 16 Zeichen lang sein.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await gameApi.createGame({ playerName: player, ...settings, ...(practice && { practice }) });
      onJoined(res, player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Raum konnte nicht erstellt werden.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (code: string) => {
    if (!validName) {
      setError('Dein Name muss 2 bis 16 Zeichen lang sein.');
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    // The current server generates five characters. New rooms will use four.
    if (mockMode && cleanCode.length !== 4) {
      setError('Der Raumcode hat 4 Zeichen.');
      return;
    }
    if (!/^[A-Z0-9]{4,5}$/.test(cleanCode)) {
      setError('Der Raumcode besteht aus 4 oder 5 Buchstaben und Ziffern.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await gameApi.joinGame(cleanCode, name);
      onJoined(res, name);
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
            {mockMode ? 'Testserver · ohne Java' : 'Mehrspieler · LAN'}
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white">
            <Wordmark />
          </h1>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm md:text-base">
            {mockMode ? 'Boote bewegen, Extras nutzen und Ballons zum Platzen bringen.'
              : 'Ab 3 Spielern. Bewege pro Zug höchstens ein Boot und wähle anschließend ein Feld.'}
          </p>
        </header>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <label htmlFor="player-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Dein Name (2–16 Zeichen)
          </label>
          <input
            type="text"
            id="player-name"
            maxLength={16}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="z. B. Kapitän Nemo"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
          />
          {error && (
            <div role="alert" className="mt-3 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Room */}
          <form
            onSubmit={(e) => { e.preventDefault(); void handleCreate(); }}
            className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                Raum erstellen
              </h2>

              <RoomSettings
                value={settings}
                playerCount={1}
                disabled={loading}
                onChange={setSettings}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold py-3 px-4 transition cursor-pointer"
            >
              {loading ? 'Erstelle Raum...' : 'Raum erstellen & Lobby öffnen'}
            </button>
            {mockMode && (
              <button type="button" className="practice" disabled={loading} onClick={() => void handleCreate(true)}>
                Mit Bots üben
              </button>
            )}
          </form>

          {/* Join Room */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col space-y-5">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Raum beitreten
            </h2>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Raumcode"
                maxLength={mockMode ? 4 : 5}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Raumcode"
                className="min-w-0 flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm font-mono tracking-widest uppercase text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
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
                    Noch keine offenen Räume. Erstelle einen Raum und teile den Code mit deinen Mitspielern.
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
