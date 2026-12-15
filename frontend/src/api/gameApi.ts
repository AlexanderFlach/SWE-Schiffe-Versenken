import { mockMode } from './mode';
import type {
  Direction,
  GameStateResponse,
  GameSummaryDto,
  JoinGameResponse,
  Orientation,
  ShootResponse,
  TurnAction,
} from '../types/game';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set('Content-Type', 'application/json');
  if (mockMode) {
    const session = sessionStorage.getItem('mock-client') ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
    sessionStorage.setItem('mock-client', session);
    headers.set('X-Mock-Session', session);
  }
  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Fehler (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) {
        message = data.error;
      }
    } catch {
      // Ignore parse failures
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const gameApi = {
  listGames(): Promise<GameSummaryDto[]> {
    return requestJson<GameSummaryDto[]>('/api/games');
  },

  createGame(params: {
    playerName: string;
    practice?: boolean;
    gridSize: number;
    maxPlayers: number;
    stormEnabled: boolean;
  }): Promise<JoinGameResponse> {
    return requestJson<JoinGameResponse>('/api/games', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  joinGame(roomCode: string, playerName: string): Promise<JoinGameResponse> {
    return requestJson<JoinGameResponse>(`/api/games/${encodeURIComponent(roomCode)}/join`, {
      method: 'POST',
      body: JSON.stringify({ playerName }),
    });
  },

  getState(roomCode: string, playerId: string): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}?playerId=${encodeURIComponent(playerId)}`,
    );
  },

  updateSettings(
    roomCode: string,
    playerId: string,
    params: { gridSize: number; maxPlayers: number; stormEnabled: boolean },
  ): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/settings?playerId=${encodeURIComponent(playerId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(params),
      },
    );
  },

  startPlacement(roomCode: string, playerId: string): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/start?playerId=${encodeURIComponent(playerId)}`,
      { method: 'POST' },
    );
  },

  randomizePlacement(roomCode: string, playerId: string): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/placement/randomize?playerId=${encodeURIComponent(playerId)}`,
      { method: 'POST' },
    );
  },

  placeShip(
    roomCode: string,
    playerId: string,
    shipId: string,
    x: number,
    y: number,
    orientation: Orientation,
  ): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/placement/ship?playerId=${encodeURIComponent(playerId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ shipId, x, y, orientation }),
      },
    );
  },

  setReady(roomCode: string, playerId: string, ready: boolean): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/placement/ready?playerId=${encodeURIComponent(playerId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ ready }),
      },
    );
  },

  moveShip(
    roomCode: string,
    playerId: string,
    shipId: string,
    direction: Direction,
  ): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/move?playerId=${encodeURIComponent(playerId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ shipId, direction }),
      },
    );
  },

  play(roomCode: string, playerId: string, revision: number, action: TurnAction): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/turn?playerId=${encodeURIComponent(playerId)}`,
      { method: 'POST', body: JSON.stringify({ revision, action }) },
    );
  },

  shoot(roomCode: string, playerId: string, x: number, y: number): Promise<ShootResponse> {
    return requestJson<ShootResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/shoot?playerId=${encodeURIComponent(playerId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ x, y }),
      },
    );
  },

  endTurn(roomCode: string, playerId: string): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/end-turn?playerId=${encodeURIComponent(playerId)}`,
      { method: 'POST' },
    );
  },

  rematch(roomCode: string, playerId: string): Promise<GameStateResponse> {
    return requestJson<GameStateResponse>(
      `/api/games/${encodeURIComponent(roomCode)}/rematch?playerId=${encodeURIComponent(playerId)}`,
      { method: 'POST' },
    );
  },
};
