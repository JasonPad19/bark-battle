import { MSG } from '../../shared/protocol.js';

function getOrCreateSessionToken() {
  const key = 'bark_battle_session_token';
  try {
    if (typeof sessionStorage !== 'undefined') {
      let existing = sessionStorage.getItem(key);
      if (!existing) {
        existing = `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
        sessionStorage.setItem(key, existing);
      }
      return existing;
    }
  } catch {
    // Fallback
  }
  return `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export class GameClient {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.connected = false;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.manualClose = false;
    this.sessionToken = getOrCreateSessionToken();
    this.activeRoomCode = null;
    this.hasOpenedOnce = false;
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manualClose = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.addEventListener('open', () => {
      const wasReconnect = this.hasOpenedOnce;
      this.hasOpenedOnce = true;
      this.connected = true;
      this.emit('connection', { connected: true, wasReconnect });

      if (wasReconnect && this.activeRoomCode) {
        this.send(MSG.REJOIN_ROOM, {
          code: this.activeRoomCode,
          sessionToken: this.sessionToken
        });
      }

      clearInterval(this.pingTimer);
      this.send(MSG.PING, { ts: Date.now() });
      this.pingTimer = setInterval(() => {
        this.send(MSG.PING, { ts: Date.now() });
      }, 8000);
    });

    ws.addEventListener('message', (evt) => {
      let data;
      try {
        data = JSON.parse(evt.data);
      } catch {
        return;
      }
      if (data.type === MSG.ROOM_STATE) {
        this.activeRoomCode = data.room?.code || null;
      } else if (data.type === MSG.ERROR && (data.rejoinFailed || data.roomClosed)) {
        this.activeRoomCode = null;
      } else if (data.type === MSG.PONG && typeof data.ts === 'number') {
        this.emit('latency', { rttMs: Math.max(1, Date.now() - data.ts) });
      }
      this.emit(data.type, data);
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      clearInterval(this.pingTimer);
      this.emit('connection', { connected: false });
      if (!this.manualClose) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 1600);
      }
    });

    ws.addEventListener('error', () => {
      this.emit('connection', { connected: false });
    });
  }

  send(type, payload = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...payload }));
      return true;
    }
    return false;
  }

  createRoom({ name, breedId, accessoryId = 'none' }) {
    return this.send(MSG.CREATE_ROOM, {
      name,
      breedId,
      accessoryId,
      sessionToken: this.sessionToken
    });
  }

  joinRoom({ code, name, breedId, accessoryId = 'none', allowSpectator = true }) {
    return this.send(MSG.JOIN_ROOM, {
      code,
      name,
      breedId,
      accessoryId,
      allowSpectator,
      sessionToken: this.sessionToken
    });
  }

  leaveRoom() {
    this.activeRoomCode = null;
    return this.send(MSG.LEAVE_ROOM, {});
  }

  updatePlayer({ name, breedId, accessoryId }) {
    return this.send(MSG.UPDATE_PLAYER, { name, breedId, accessoryId });
  }

  setSettings({ mode, roundSeconds, allowTapBark, seriesType, arenaTheme }) {
    return this.send(MSG.SET_SETTINGS, { mode, roundSeconds, allowTapBark, seriesType, arenaTheme });
  }

  setReady(ready) {
    return this.send(MSG.SET_READY, { ready });
  }

  rematch() {
    return this.send(MSG.REMATCH, {});
  }

  sendEmote(emoteId) {
    return this.send(MSG.SEND_EMOTE, { emoteId });
  }

  sendCheer(emoji) {
    return this.send(MSG.SPECTATOR_CHEER, { emoji });
  }

  sendBarkTelemetry(telemetry) {
    return this.send(MSG.BARK_TELEMETRY, telemetry);
  }

  sendRtcSignal(signal) {
    return this.send(MSG.RTC_SIGNAL, { signal });
  }

  close() {
    this.manualClose = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }
}
