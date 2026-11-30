import { MSG } from '../../shared/protocol.js';

export class GameClient {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.connected = false;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.manualClose = false;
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
      this.connected = true;
      this.emit('connection', { connected: true });
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        this.send(MSG.PING, { ts: Date.now() });
      }, 15000);
    });

    ws.addEventListener('message', (evt) => {
      let data;
      try {
        data = JSON.parse(evt.data);
      } catch {
        return;
      }
      this.emit(data.type, data);
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      clearInterval(this.pingTimer);
      this.emit('connection', { connected: false });
      if (!this.manualClose) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 1800);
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

  createRoom({ name, breedId }) {
    return this.send(MSG.CREATE_ROOM, { name, breedId });
  }

  joinRoom({ code, name, breedId }) {
    return this.send(MSG.JOIN_ROOM, { code, name, breedId });
  }

  updatePlayer({ name, breedId }) {
    return this.send(MSG.UPDATE_PLAYER, { name, breedId });
  }

  setSettings({ mode, roundSeconds }) {
    return this.send(MSG.SET_SETTINGS, { mode, roundSeconds });
  }

  setReady(ready) {
    return this.send(MSG.SET_READY, { ready });
  }

  rematch() {
    return this.send(MSG.REMATCH, {});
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
