import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { MSG } from '../shared/protocol.js';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

export function createGameServer({ port = Number(process.env.PORT) || 3001, serveStatic = true } = {}) {
  const manager = new RoomManager();
  const sockets = new Map(); // playerId -> ws
  let nextPlayerSeq = 1;

  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: manager.rooms.size }));
      return;
    }

    if (!serveStatic || !fs.existsSync(DIST_DIR)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bark Battle WebSocket server is running.');
      return;
    }

    const reqPath = (req.url || '/').split('?')[0];
    let filePath = path.join(DIST_DIR, reqPath === '/' ? 'index.html' : reqPath);
    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  function send(ws, type, payload = {}) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, ...payload }));
    }
  }

  function broadcastRoom(room, type, extra = {}) {
    const serialized = manager.serializeRoom(room);
    for (const p of room.players) {
      const ws = sockets.get(p.id);
      send(ws, type, { room: serialized, youId: p.id, ...extra });
    }
  }

  wss.on('connection', (ws) => {
    const playerId = `p_${Date.now().toString(36)}_${nextPlayerSeq++}`;
    sockets.set(playerId, ws);

    ws.on('message', (raw) => {
      let data;
      try {
        data = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (data.type) {
        case MSG.PING: {
          send(ws, MSG.PONG, { ts: data.ts });
          break;
        }
        case MSG.CREATE_ROOM: {
          const room = manager.createRoom(playerId, {
            name: data.name,
            breedId: data.breedId
          });
          broadcastRoom(room, MSG.ROOM_STATE);
          break;
        }
        case MSG.JOIN_ROOM: {
          const result = manager.joinRoom(playerId, data.code, {
            name: data.name,
            breedId: data.breedId
          });
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.UPDATE_PLAYER: {
          const result = manager.updatePlayer(playerId, {
            name: data.name,
            breedId: data.breedId
          });
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.SET_SETTINGS: {
          const result = manager.setSettings(playerId, {
            mode: data.mode,
            roundSeconds: data.roundSeconds
          });
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.SET_READY: {
          const result = manager.setReady(playerId, data.ready);
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.REMATCH: {
          const result = manager.rematch(playerId);
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.BARK_TELEMETRY: {
          const result = manager.processBarkTelemetry(playerId, data);
          if (!result) break;

          // Relay opponent bark animation & live similarity to the other player
          for (const p of result.room.players) {
            if (p.id !== playerId) {
              send(sockets.get(p.id), MSG.OPPONENT_BARK, result.broadcastBark);
            }
          }

          if (result.matchEnded) {
            broadcastRoom(result.room, MSG.MATCH_RESULT);
          } else if (result.broadcastBark.isBarkBurst || result.broadcastBark.volume > 0.1) {
            broadcastRoom(result.room, MSG.ROOM_STATE);
          }
          break;
        }
        case MSG.RTC_SIGNAL: {
          const room = manager.getRoomByPlayer(playerId);
          if (!room) break;
          for (const p of room.players) {
            if (p.id !== playerId) {
              send(sockets.get(p.id), MSG.RTC_SIGNAL, {
                fromId: playerId,
                signal: data.signal
              });
            }
          }
          break;
        }
        default:
          break;
      }
    });

    ws.on('close', () => {
      sockets.delete(playerId);
      const remainingRoom = manager.leaveCurrentRoom(playerId);
      if (remainingRoom) {
        broadcastRoom(remainingRoom, MSG.ROOM_STATE, {
          notice: 'Opponent disconnected. Returned to room lobby.'
        });
      }
    });
  });

  const tickInterval = setInterval(() => {
    const { stateUpdates, matchResults } = manager.tick(Date.now());
    for (const room of stateUpdates) {
      const isResult = matchResults.includes(room);
      broadcastRoom(room, isResult ? MSG.MATCH_RESULT : MSG.ROOM_STATE);
    }
  }, 150);

  server.listen(port, () => {
    console.log(`[BarkBattle] Server listening on http://localhost:${port}`);
  });

  return {
    server,
    wss,
    manager,
    close() {
      clearInterval(tickInterval);
      wss.close();
      server.close();
    }
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createGameServer();
}
