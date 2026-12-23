import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { MSG } from '../shared/protocol.js';
import { RoomManager } from './roomManager.js';
import {
  MemberSessionStore,
  detectConfiguredProvider,
  editLivingPageWithAI
} from './livingPageAi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const MAX_JSON_BODY_BYTES = 64 * 1024;

function loadDotEnv() {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env
  }
}

loadDotEnv();

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_JSON_BODY_BYTES) {
        const err = new Error('PAYLOAD_TOO_LARGE');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const err = new Error('INVALID_JSON');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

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

export function createGameServer({
  port = Number(process.env.PORT) || 3001,
  serveStatic = true,
  reconnectGraceMs = 12000
} = {}) {
  const manager = new RoomManager();
  const memberStore = new MemberSessionStore();
  const sockets = new Map(); // playerId -> ws
  const disconnectTimers = new Map(); // sessionToken -> timeout
  let nextPlayerSeq = 1;

  const server = http.createServer(async (req, res) => {
    const reqPath = (req.url || '/').split('?')[0];

    if (reqPath === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: manager.rooms.size }));
      return;
    }

    if (reqPath === '/metrics') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(manager.getMetrics(), null, 2));
      return;
    }

    if (reqPath === '/api/living-page/status' && req.method === 'GET') {
      const sessionId = req.headers['x-member-session'] || 'default_member';
      const info = detectConfiguredProvider(process.env);
      const member = memberStore.getOrCreate(sessionId);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          aiConfigured: info.provider !== 'local',
          provider: info.provider,
          model: info.model,
          member
        })
      );
      return;
    }

    if (reqPath === '/api/living-page/member' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const sessionId = req.headers['x-member-session'] || 'default_member';
        const tier = body?.tier === 'free' ? 'free' : 'pro';
        const member = memberStore.setTier(sessionId, tier);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, member }));
      } catch (err) {
        const status = err?.statusCode || 500;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Request failed.' }));
      }
      return;
    }

    if (reqPath === '/api/living-page/edit' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const instruction = String(body?.instruction || '').trim();
        if (!instruction) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Missing instruction.' }));
          return;
        }
        const sessionId = req.headers['x-member-session'] || 'default_member';
        const quota = memberStore.consumeEdit(sessionId);
        if (!quota.allowed) {
          res.writeHead(402, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              ok: false,
              error: 'QUOTA_EXCEEDED',
              message: '本月免费体验次数已用完，切换为尊享会员即可继续无限次修改',
              member: quota.member
            })
          );
          return;
        }
        const result = await editLivingPageWithAI({
          state: body.state || {},
          targetBlockId: body.targetBlockId || null,
          selectedText: body.selectedText || '',
          mode: body.mode || 'block',
          instruction,
          env: process.env
        });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ...result, member: quota.member }));
      } catch (err) {
        const status = err?.statusCode || 500;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Request failed.' }));
      }
      return;
    }

    if (!serveStatic || !fs.existsSync(DIST_DIR)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bark Battle WebSocket server is running.');
      return;
    }

    let targetFile = reqPath === '/' ? 'index.html' : reqPath;
    if (reqPath === '/living-page' || reqPath === '/living-page/') {
      targetFile = 'living-page.html';
    }
    let filePath = path.join(DIST_DIR, targetFile);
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
      send(ws, type, { room: serialized, youId: p.id, role: 'player', ...extra });
    }
    for (const s of room.spectators) {
      const ws = sockets.get(s.id);
      send(ws, type, { room: serialized, youId: s.id, role: 'spectator', ...extra });
    }
  }

  function broadcastRoomPeers(room, senderId, type, payload = {}) {
    for (const p of room.players) {
      if (p.id !== senderId) send(sockets.get(p.id), type, payload);
    }
    for (const s of room.spectators) {
      if (s.id !== senderId) send(sockets.get(s.id), type, payload);
    }
  }

  function clearDisconnectTimer(token) {
    if (!token) return;
    const t = disconnectTimers.get(token);
    if (t) {
      clearTimeout(t);
      disconnectTimers.delete(token);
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
            breedId: data.breedId,
            accessoryId: data.accessoryId,
            sessionToken: data.sessionToken
          });
          broadcastRoom(room, MSG.ROOM_STATE);
          break;
        }
        case MSG.JOIN_ROOM: {
          const result = manager.joinRoom(playerId, data.code, {
            name: data.name,
            breedId: data.breedId,
            accessoryId: data.accessoryId,
            sessionToken: data.sessionToken,
            allowSpectator: data.allowSpectator !== false
          });
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error, canSpectate: result.canSpectate });
          } else {
            const notice =
              result.role === 'spectator'
                ? `${result.room.spectators[result.room.spectators.length - 1]?.name || 'A friend'} joined to spectate & cheer!`
                : undefined;
            broadcastRoom(result.room, MSG.ROOM_STATE, notice ? { notice } : {});
          }
          break;
        }
        case MSG.REJOIN_ROOM: {
          clearDisconnectTimer(data.sessionToken);
          const result = manager.rejoinRoom(playerId, data.code, data.sessionToken);
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error, rejoinFailed: true });
          } else {
            if (result.oldId) sockets.delete(result.oldId);
            broadcastRoom(result.room, MSG.ROOM_STATE, {
              notice: 'Player reconnected!'
            });
          }
          break;
        }
        case MSG.LEAVE_ROOM: {
          const currentRoom = manager.getRoomByPlayer(playerId);
          const isLastFighter =
            currentRoom &&
            currentRoom.players.length === 1 &&
            currentRoom.players[0].id === playerId;
          if (isLastFighter && currentRoom.spectators.length > 0) {
            for (const s of currentRoom.spectators) {
              send(sockets.get(s.id), MSG.ERROR, {
                message: 'Host closed the room.',
                roomClosed: true
              });
            }
          }
          const remainingRoom = manager.leaveCurrentRoom(playerId);
          send(ws, MSG.ROOM_STATE, { room: null, youId: playerId });
          if (remainingRoom) {
            broadcastRoom(remainingRoom, MSG.ROOM_STATE, {
              notice: 'A player left the room.'
            });
          }
          break;
        }
        case MSG.UPDATE_PLAYER: {
          const result = manager.updatePlayer(playerId, {
            name: data.name,
            breedId: data.breedId,
            accessoryId: data.accessoryId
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
            roundSeconds: data.roundSeconds,
            allowTapBark: data.allowTapBark,
            seriesType: data.seriesType,
            arenaTheme: data.arenaTheme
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
          const result = manager.voteRematch(playerId);
          if (result.error) {
            send(ws, MSG.ERROR, { message: result.error });
          } else {
            broadcastRoom(result.room, MSG.ROOM_STATE, {
              notice: result.readyToLobby ? 'Rematch ready!' : 'Opponent wants a rematch!'
            });
          }
          break;
        }
        case MSG.SEND_EMOTE: {
          const result = manager.recordEmote(playerId, data.emoteId);
          if (!result || result.rateLimited) break;
          for (const p of result.room.players) {
            send(sockets.get(p.id), MSG.EMOTE_EVENT, result.event);
          }
          for (const s of result.room.spectators) {
            send(sockets.get(s.id), MSG.EMOTE_EVENT, result.event);
          }
          break;
        }
        case MSG.SPECTATOR_CHEER: {
          const result = manager.recordCheer(playerId, data.emoji);
          if (!result || result.rateLimited) break;
          for (const p of result.room.players) {
            send(sockets.get(p.id), MSG.CHEER_EVENT, result.event);
          }
          for (const s of result.room.spectators) {
            send(sockets.get(s.id), MSG.CHEER_EVENT, result.event);
          }
          break;
        }
        case MSG.BARK_TELEMETRY: {
          const result = manager.processBarkTelemetry(playerId, data);
          if (!result) break;

          broadcastRoomPeers(result.room, playerId, MSG.OPPONENT_BARK, result.broadcastBark);

          if (result.matchEnded) {
            broadcastRoom(result.room, MSG.MATCH_RESULT);
          } else if (
            result.roundEnded ||
            result.broadcastBark.isBarkBurst ||
            result.broadcastBark.volume > 0.1
          ) {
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
      const disc = manager.markDisconnected(playerId);
      if (!disc) return;

      if (!disc.isFighter) {
        if (disc.room) broadcastRoom(disc.room, MSG.ROOM_STATE);
        return;
      }

      const { room, player } = disc;
      const token = player.sessionToken;
      broadcastRoom(room, MSG.ROOM_STATE, {
        notice: `${player.name} connection interrupted — waiting ${Math.round(reconnectGraceMs / 1000)}s to reconnect...`
      });

      clearDisconnectTimer(token);
      const timer = setTimeout(() => {
        disconnectTimers.delete(token);
        const activeRoom = manager.getRoomByPlayer(player.id);
        const stillSameDisconnected = activeRoom?.players.find(
          (p) => p.id === player.id && !p.connected
        );
        if (!stillSameDisconnected) return;

        if (activeRoom.players.length === 1 && activeRoom.spectators.length > 0) {
          for (const s of activeRoom.spectators) {
            send(sockets.get(s.id), MSG.ERROR, {
              message: 'Host left the room.',
              roomClosed: true
            });
          }
        }

        const remainingRoom = manager.leaveCurrentRoom(player.id);
        if (remainingRoom) {
          broadcastRoom(remainingRoom, MSG.ROOM_STATE, {
            notice: 'Opponent disconnected. Returned to room lobby.'
          });
        }
      }, reconnectGraceMs);
      disconnectTimers.set(token, timer);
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
      for (const t of disconnectTimers.values()) clearTimeout(t);
      disconnectTimers.clear();
      wss.close();
      server.close();
    }
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createGameServer();
}
