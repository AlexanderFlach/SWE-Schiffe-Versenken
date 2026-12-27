import { randomInt } from 'node:crypto';
import type { Plugin } from 'vite';
import type { GameSummaryDto, TurnAction } from '../src/types/game.ts';
import { check } from './fleet.ts';
import { makePlayer } from './player.ts';
import { Room } from './room.ts';

function newCode(rooms: Map<string, Room>) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code: string;
  do {
    code = Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

export function mockApi(): Plugin {
  const rooms = new Map<string, Room>();

  function route(method: string, url: URL, body: Record<string, unknown>, token: string) {
    const [, code, path, step] = url.pathname.split('/');
    const now = Date.now();
    const settings = () => ({
      gridSize: Number(body.gridSize), maxPlayers: Number(body.maxPlayers), stormEnabled: body.stormEnabled === true,
    });
    const newPlayer = () => {
      const name = String(body.playerName ?? '').trim();
      check(name.length >= 2 && name.length <= 16, 'Bitte 2 bis 16 Zeichen eingeben.');
      return makePlayer(name, token);
    };
    if (!code && method === 'GET') {
      const results: GameSummaryDto[] = [];
      for (const [id, r] of rooms) {
        if (now - r.lastActivity > 3600000) rooms.delete(id);
        else if (r.phase === 'LOBBY') results.push({
          ...r.settings, roomCode: id, hostName: r.players[0].name, phase: r.phase, playerCount: r.players.length,
        });
      }
      return results;
    }
    check(token.length > 0, 'Sitzung fehlt.');
    if (!code && method === 'POST') {
      const host = newPlayer();
      const room = new Room(newCode(rooms), host, settings());
      if (body.practice) {
        for (const name of ['Mira', 'Kiko', 'Pico']) {
          if (room.players.length >= Math.min(3, room.settings.maxPlayers)) break;
          if (host.name.toLowerCase() !== name.toLowerCase()) room.join(makePlayer(name, '', true));
        }
        room.start(now);
      }
      rooms.set(room.code, room);
      return { roomCode: room.code, playerId: host.id, state: room.state(host.id) };
    }
    const room = rooms.get(code);
    check(room, 'Raum nicht gefunden. Der Testserver wurde möglicherweise neu gestartet.');
    room.advance(now);
    room.lastActivity = now;
    if (path === 'join' && method === 'POST') {
      const p = newPlayer();
      room.join(p);
      return { roomCode: code, playerId: p.id, state: room.state(p.id) };
    }
    const p = room.players.find((u) => u.id === url.searchParams.get('playerId') && u.token === token);
    check(p, 'Sitzung ungültig.');
    p.lastSeen = now;
    if (!path && method === 'GET') return room.state(p.id);
    if (path === 'placement' && method === 'POST') room.placement(p, step, body, now);
    else if (path === 'turn' && method === 'POST') room.play(p, body.action as TurnAction, Number(body.revision), now);
    else {
      check(p === room.players[0], 'Nur der Host darf das Spiel verwalten.');
      if (path === 'settings' && method === 'PATCH') room.configure(settings());
      else if (path === 'start' && method === 'POST') room.start(now);
      else if (path === 'rematch' && method === 'POST') room.reset();
      else throw new Error('Unbekannte Aktion.');
    }
    return room.state(p.id);
  }

  return {
    name: 'friendships-mock-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/games', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        try {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk;
            check(raw.length <= 8192, 'Anfrage zu groß.');
          }
          const result = route(req.method ?? '', new URL(req.url ?? '/', 'http://localhost'),
            raw ? JSON.parse(raw) : {}, String(req.headers['x-mock-session'] ?? ''));
          res.end(JSON.stringify(result));
        } catch (error) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Ungültige Aktion.' }));
        }
      });
    },
  };
}
