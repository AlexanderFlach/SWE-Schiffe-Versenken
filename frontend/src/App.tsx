import { mockMode } from './api/mode';
import { useEffect, useState } from 'react';
import { gameApi } from './api/gameApi';
import { GameRoom } from './components/GameRoom';
import { LobbyScreen } from './components/LobbyScreen';
import type { GameStateResponse, JoinGameResponse } from './types/game';

interface SavedSession {
  roomCode: string;
  playerId: string;
  playerName: string;
}

const SESSION_KEY = mockMode ? 'friendships_mock_session' : 'battleship_royale_session';

function loadSavedSession(): SavedSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSession;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] = useState<SavedSession | null>(() => loadSavedSession());
  const [initialState, setInitialState] = useState<GameStateResponse | null>(null);
  const [restoring, setRestoring] = useState<boolean>(() => loadSavedSession() !== null);

  useEffect(() => {
    if (!session || (initialState && initialState.roomCode === session.roomCode)) {
      return;
    }
    let active = true;
    gameApi
      .getState(session.roomCode, session.playerId)
      .then((state) => {
        if (active) {
          setInitialState(state);
          setRestoring(false);
        }
      })
      .catch(() => {
        if (active) {
          window.sessionStorage.removeItem(SESSION_KEY);
          setSession(null);
          setInitialState(null);
          setRestoring(false);
        }
      });
    return () => {
      active = false;
    };
  }, [session, initialState]);

  const handleJoined = (res: JoinGameResponse, playerName: string) => {
    const nextSession: SavedSession = {
      roomCode: res.roomCode,
      playerId: res.playerId,
      playerName,
    };
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    setInitialState(res.state);
    setSession(nextSession);
  };

  const handleLeave = () => {
    window.sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setInitialState(null);
  };

  if (restoring) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center">
        Verbinde mit Raum...
      </div>
    );
  }

  if (session && initialState) {
    return (
      <GameRoom
        roomCode={session.roomCode}
        playerId={session.playerId}
        initialState={initialState}
        onLeave={handleLeave}
      />
    );
  }

  return <LobbyScreen initialName={session?.playerName ?? ''} onJoined={handleJoined} />;
}
