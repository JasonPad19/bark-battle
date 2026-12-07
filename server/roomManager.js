import {
  BREEDS,
  BREED_LIST,
  computeBreedSimilarity,
  computeCanineAuthenticity,
  identifyBestBreed
} from '../shared/breeds.js';
import { ARENAS } from '../shared/arenas.js';
import { ACCESSORIES, CHEER_EMOJIS, EMOTES } from '../shared/cosmetics.js';
import {
  COUNTDOWN_SECONDS,
  DEFAULT_ROUND_SECONDS,
  FEVER_MULTIPLIER,
  FEVER_TIME_SECONDS,
  KO_BALANCE_THRESHOLD,
  MATCH_MODES,
  ROOM_STATES,
  ROUND_OVER_SECONDS
} from '../shared/protocol.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function sanitizeName(name, fallback) {
  return String(name || fallback).trim().slice(0, 18) || fallback;
}

function createEmptyPlayerStats() {
  return {
    totalPower: 0,
    barkCount: 0,
    bestBarkSimilarity: 0,
    bestMatchedBreedId: null,
    similaritySum: 0,
    similaritySamples: 0,
    combo: 0,
    maxCombo: 0,
    lastStrongBarkAt: -Infinity,
    lastBurstAt: -Infinity,
    recentBurstTimestamps: [],
    lastSustainAt: -Infinity,
    lastEmoteAt: -Infinity,
    lastAuthenticity: 0,
    lastSimilarity: 0,
    lastMatchedBreedId: null,
    lastHint: ''
  };
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.playerRoom = new Map();
    this.metrics = {
      roomsCreated: 0,
      matchesStarted: 0,
      matchesFinished: 0,
      koWins: 0,
      timeWins: 0,
      draws: 0,
      disconnects: 0,
      rejoins: 0,
      byBreed: {}
    };
    for (const b of BREED_LIST) {
      this.metrics.byBreed[b.id] = {
        roundsPlayed: 0,
        wins: 0,
        similaritySum: 0,
        similaritySamples: 0
      };
    }
  }

  generateRoomCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 5; i++) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  createRoom(playerId, { name, breedId, accessoryId, sessionToken } = {}) {
    this.leaveCurrentRoom(playerId);
    const code = this.generateRoomCode();
    const validBreed = BREEDS[breedId] ? breedId : 'pomeranian';
    const validAccessory = ACCESSORIES[accessoryId] ? accessoryId : 'none';
    this.metrics.roomsCreated += 1;

    const room = {
      code,
      hostId: playerId,
      state: ROOM_STATES.LOBBY,
      settings: {
        mode: MATCH_MODES.BREED_TARGET,
        roundSeconds: DEFAULT_ROUND_SECONDS,
        allowTapBark: false,
        seriesType: 'bo1', // 'bo1' | 'bo3'
        arenaTheme: 'plaza' // 'plaza' | 'izakaya' | 'harbour'
      },
      players: [
        {
          id: playerId,
          sessionToken: sessionToken || playerId,
          slot: 0,
          name: sanitizeName(name, 'Player 1'),
          breedId: validBreed,
          accessoryId: validAccessory,
          ready: false,
          connected: true,
          stats: createEmptyPlayerStats()
        }
      ],
      spectators: [],
      rematchVotes: [],
      roundNumber: 1,
      totalRounds: 1,
      roundWins: [0, 0],
      roundWinnerSlot: null,
      balance: 50,
      feverActive: false,
      everReachedFever: false,
      countdownRemaining: 0,
      remainingSeconds: DEFAULT_ROUND_SECONDS,
      phaseStartedAt: 0,
      lastTickAt: Date.now(),
      winnerSlot: null,
      winReason: null
    };

    this.rooms.set(code, room);
    this.playerRoom.set(playerId, code);
    return room;
  }

  joinRoom(
    playerId,
    codeInput,
    { name, breedId, accessoryId, sessionToken, allowSpectator = false } = {}
  ) {
    const code = String(codeInput || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { error: `Room "${code}" not found.` };
    }

    const existing = room.players.find((p) => p.id === playerId);
    if (existing) {
      return { room, role: 'player' };
    }
    const existingSpec = room.spectators.find((s) => s.id === playerId);
    if (existingSpec) {
      return { room, role: 'spectator' };
    }

    const isFull = room.players.length >= 2;
    const isActiveMatch =
      room.state === ROOM_STATES.FIGHTING ||
      room.state === ROOM_STATES.COUNTDOWN ||
      room.state === ROOM_STATES.ROUND_OVER;

    if (isFull || isActiveMatch) {
      if (allowSpectator && room.spectators.length < 12) {
        this.leaveCurrentRoom(playerId);
        room.spectators.push({
          id: playerId,
          sessionToken: sessionToken || playerId,
          name: sanitizeName(name, `Spectator ${room.spectators.length + 1}`),
          connected: true,
          lastCheerAt: -Infinity
        });
        this.playerRoom.set(playerId, code);
        return { room, role: 'spectator' };
      }

      if (isFull) {
        return { error: `Room "${code}" is already full (2/2 players).`, canSpectate: true };
      }
      return { error: `Room "${code}" is currently in a match.`, canSpectate: true };
    }

    this.leaveCurrentRoom(playerId);

    const usedSlot = room.players[0]?.slot ?? -1;
    const slot = usedSlot === 0 ? 1 : 0;
    const defaultBreed = slot === 0 ? 'pomeranian' : 'shiba';
    const validBreed = BREEDS[breedId] ? breedId : defaultBreed;
    const validAccessory = ACCESSORIES[accessoryId] ? accessoryId : 'none';

    room.players.push({
      id: playerId,
      sessionToken: sessionToken || playerId,
      slot,
      name: sanitizeName(name, `Player ${slot + 1}`),
      breedId: validBreed,
      accessoryId: validAccessory,
      ready: false,
      connected: true,
      stats: createEmptyPlayerStats()
    });

    room.players.sort((a, b) => a.slot - b.slot);
    this.playerRoom.set(playerId, code);
    return { room, role: 'player' };
  }

  markDisconnected(playerId) {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;

    const spec = room.spectators.find((s) => s.id === playerId);
    if (spec) {
      this.leaveCurrentRoom(playerId);
      return { room, isFighter: false };
    }

    const player = room.players.find((p) => p.id === playerId);
    if (player) {
      player.connected = false;
      this.metrics.disconnects += 1;
      return { room, player, isFighter: true };
    }
    return null;
  }

  rejoinRoom(newPlayerId, codeInput, sessionToken) {
    const code = String(codeInput || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { error: 'Room no longer exists.' };
    if (!sessionToken) return { error: 'Missing session token.' };

    const fighter = room.players.find((p) => p.sessionToken === sessionToken);
    if (fighter) {
      const oldId = fighter.id;
      this.playerRoom.delete(oldId);
      fighter.id = newPlayerId;
      fighter.connected = true;
      if (room.hostId === oldId) {
        room.hostId = newPlayerId;
      }
      this.playerRoom.set(newPlayerId, code);
      this.metrics.rejoins += 1;
      return { room, role: 'player', oldId };
    }

    const spec = room.spectators.find((s) => s.sessionToken === sessionToken);
    if (spec) {
      this.playerRoom.delete(spec.id);
      spec.id = newPlayerId;
      spec.connected = true;
      this.playerRoom.set(newPlayerId, code);
      return { room, role: 'spectator' };
    }

    return { error: 'Session expired or not found in room.' };
  }

  leaveCurrentRoom(playerId) {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;

    this.playerRoom.delete(playerId);
    const room = this.rooms.get(code);
    if (!room) return null;

    const wasSpec = room.spectators.some((s) => s.id === playerId);
    if (wasSpec) {
      room.spectators = room.spectators.filter((s) => s.id !== playerId);
      if (room.players.length === 0 && room.spectators.length === 0) {
        this.rooms.delete(code);
        return null;
      }
      return room;
    }

    room.players = room.players.filter((p) => p.id !== playerId);
    room.rematchVotes = room.rematchVotes.filter((id) => id !== playerId);
    if (room.players.length === 0) {
      for (const s of room.spectators) {
        this.playerRoom.delete(s.id);
      }
      room.spectators = [];
      this.rooms.delete(code);
      return null;
    }

    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
    }

    if (room.state !== ROOM_STATES.LOBBY) {
      room.state = ROOM_STATES.LOBBY;
      room.balance = 50;
      room.feverActive = false;
      room.everReachedFever = false;
      room.roundNumber = 1;
      room.roundWins = [0, 0];
      room.winnerSlot = null;
      room.winReason = null;
    }
    for (const p of room.players) {
      p.ready = false;
      p.stats = createEmptyPlayerStats();
    }
    return room;
  }

  getRoomByPlayer(playerId) {
    const code = this.playerRoom.get(playerId);
    return code ? this.rooms.get(code) || null : null;
  }

  updatePlayer(playerId, { name, breedId, accessoryId } = {}) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (room.state !== ROOM_STATES.LOBBY && room.state !== ROOM_STATES.FINISHED) {
      return { error: 'Cannot change fighter during an active battle.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Only active fighters can customize a dog.' };

    if (typeof name === 'string' && name.trim()) {
      player.name = sanitizeName(name, player.name);
    }
    if (breedId && BREEDS[breedId]) {
      player.breedId = breedId;
      player.ready = false;
    }
    if (accessoryId && ACCESSORIES[accessoryId]) {
      player.accessoryId = accessoryId;
    }
    return { room };
  }

  setSettings(playerId, { mode, roundSeconds, allowTapBark, seriesType, arenaTheme } = {}) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (room.state !== ROOM_STATES.LOBBY) {
      return { error: 'Settings can only be changed in the lobby.' };
    }
    if (room.hostId !== playerId && room.players.length > 1) {
      return { error: 'Only the room host can change match settings.' };
    }
    if (
      mode === MATCH_MODES.BREED_TARGET ||
      mode === MATCH_MODES.FREESTYLE ||
      mode === MATCH_MODES.ROULETTE
    ) {
      room.settings.mode = mode;
    }
    if ([20, 30, 45].includes(Number(roundSeconds))) {
      room.settings.roundSeconds = Number(roundSeconds);
      room.remainingSeconds = room.settings.roundSeconds;
    }
    if (typeof allowTapBark === 'boolean') {
      room.settings.allowTapBark = allowTapBark;
    }
    if (seriesType === 'bo1' || seriesType === 'bo3') {
      room.settings.seriesType = seriesType;
      room.totalRounds = seriesType === 'bo3' ? 3 : 1;
    }
    if (arenaTheme && ARENAS[arenaTheme]) {
      room.settings.arenaTheme = arenaTheme;
    }
    for (const p of room.players) {
      p.ready = false;
    }
    return { room };
  }

  setReady(playerId, ready, nowMs = Date.now()) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (room.state !== ROOM_STATES.LOBBY) {
      return { error: 'Room is not in lobby.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Spectators cannot ready up.' };

    player.ready = Boolean(ready);

    if (room.players.length === 2 && room.players.every((p) => p.ready)) {
      this.startSeries(room, nowMs);
    }
    return { room };
  }

  assignRouletteBreeds(room) {
    if (room.settings.mode !== MATCH_MODES.ROULETTE) return;
    const pool = BREED_LIST;
    const b1 = pool[Math.floor(Math.random() * pool.length)];
    let b2 = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && b2.id === b1.id) {
      b2 = pool[(pool.indexOf(b1) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
    }
    if (room.players[0]) room.players[0].breedId = b1.id;
    if (room.players[1]) room.players[1].breedId = b2.id;
  }

  startSeries(room, nowMs = Date.now()) {
    room.roundNumber = 1;
    room.totalRounds = room.settings.seriesType === 'bo3' ? 3 : 1;
    room.roundWins = [0, 0];
    room.roundWinnerSlot = null;
    room.rematchVotes = [];
    this.metrics.matchesStarted += 1;
    this.startCountdown(room, nowMs);
  }

  startCountdown(room, nowMs = Date.now()) {
    this.assignRouletteBreeds(room);
    room.state = ROOM_STATES.COUNTDOWN;
    room.balance = 50;
    room.feverActive = false;
    room.everReachedFever = false;
    room.winnerSlot = null;
    room.winReason = null;
    room.countdownRemaining = COUNTDOWN_SECONDS;
    room.remainingSeconds = room.settings.roundSeconds;
    room.phaseStartedAt = nowMs;
    room.lastTickAt = nowMs;
    for (const p of room.players) {
      p.stats = createEmptyPlayerStats();
    }
  }

  rematch(playerId) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (!room.players.some((p) => p.id === playerId)) {
      return { error: 'Only fighters can request a rematch.' };
    }
    this.resetRoomToLobby(room);
    return { room };
  }

  voteRematch(playerId) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (!room.players.some((p) => p.id === playerId)) {
      return { error: 'Only fighters can vote for a rematch.' };
    }
    if (room.state !== ROOM_STATES.FINISHED) {
      this.resetRoomToLobby(room);
      return { room, readyToLobby: true };
    }
    if (!room.rematchVotes.includes(playerId)) {
      room.rematchVotes.push(playerId);
    }
    const connectedFighters = room.players.filter((p) => p.connected !== false);
    if (connectedFighters.length <= 1 || room.rematchVotes.length >= connectedFighters.length) {
      this.resetRoomToLobby(room);
      return { room, readyToLobby: true };
    }
    return { room, readyToLobby: false };
  }

  resetRoomToLobby(room) {
    room.state = ROOM_STATES.LOBBY;
    room.balance = 50;
    room.feverActive = false;
    room.everReachedFever = false;
    room.roundNumber = 1;
    room.roundWins = [0, 0];
    room.roundWinnerSlot = null;
    room.rematchVotes = [];
    room.winnerSlot = null;
    room.winReason = null;
    room.remainingSeconds = room.settings.roundSeconds;
    for (const p of room.players) {
      p.ready = false;
      p.stats = createEmptyPlayerStats();
    }
  }

  recordEmote(playerId, emoteId, nowMs = Date.now()) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const emote = EMOTES[emoteId];
    if (!emote) return null;

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    if (nowMs - player.stats.lastEmoteAt < 1200) {
      return { rateLimited: true };
    }
    player.stats.lastEmoteAt = nowMs;

    return {
      room,
      event: {
        slot: player.slot,
        playerId,
        name: player.name,
        emoteId: emote.id,
        emoji: emote.emoji,
        label: emote.label,
        anim: emote.anim
      }
    };
  }

  recordCheer(playerId, emoji, nowMs = Date.now()) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    if (!CHEER_EMOJIS.includes(emoji)) return null;

    const spec = room.spectators.find((s) => s.id === playerId);
    const fighter = room.players.find((p) => p.id === playerId);
    const sender = spec || fighter;
    if (!sender) return null;

    const lastAt = spec ? spec.lastCheerAt : fighter.stats.lastEmoteAt;
    if (nowMs - lastAt < 600) {
      return { rateLimited: true };
    }
    if (spec) spec.lastCheerAt = nowMs;
    else fighter.stats.lastEmoteAt = nowMs;

    return {
      room,
      event: {
        playerId,
        name: sender.name,
        emoji,
        isSpectator: Boolean(spec)
      }
    };
  }

  /**
   * Authoritatively verifies client telemetry using raw acoustic features when provided (BB-015),
   * while remaining backwards-compatible with Tap-Bark Assist and legacy telemetry payloads.
   */
  verifyAcousticScores(room, player, telemetry) {
    const volume = clamp(Number(telemetry.volume) || 0, 0, 1);
    const f0Hz = clamp(Number(telemetry.f0Hz) || 0, 0, 2000);
    const durationMs = clamp(Number(telemetry.durationMs) || 0, 0, 5000);
    const isTapBark = Boolean(telemetry.isTapBark);

    if (isTapBark && (room.settings.allowTapBark || room.code)) {
      return {
        authenticity: clamp(Number(telemetry.authenticity) || 0.78, 0, 0.85),
        breedSimilarity: clamp(Number(telemetry.breedSimilarity) || 0.75, 0, 0.86),
        matchedBreedId: player.breedId,
        verifiedByServer: false
      };
    }

    if (telemetry.features && telemetry.rawSignal && typeof telemetry.features === 'object') {
      const f = telemetry.features;
      const r = telemetry.rawSignal;
      const cleanFeatures = {
        f0Hz: clamp(Number(f.f0Hz) || 0, 0, 1400),
        centroidHz: clamp(Number(f.centroidHz) || 0, 0, 6000),
        durationMs: clamp(Number(f.durationMs) || 0, 0, 4000),
        roughness: clamp(Number(f.roughness) || 0, 0, 1),
        cadenceHz: clamp(Number(f.cadenceHz) || 0, 0, 12),
        pitchGlide: clamp(Number(f.pitchGlide) || 0, 0, 1)
      };

      const verifiedAuth =
        volume > 0.04
          ? computeCanineAuthenticity({
              rms: clamp(Number(r.rms) || volume * 0.25, 0, 1),
              harmonicity: clamp(Number(r.harmonicity) || 0, 0, 1),
              centroidHz: cleanFeatures.centroidHz,
              spectralFlatness: clamp(Number(r.spectralFlatness) ?? 0.5, 0, 1),
              zcr: clamp(Number(r.zcr) || 0.1, 0, 1),
              durationMs: Math.max(80, cleanFeatures.durationMs),
              pitchGlide: cleanFeatures.pitchGlide,
              attackSharpness: clamp(Number(r.attackSharpness) || 0, 0, 1),
              spectralFlux: clamp(Number(r.spectralFlux) ?? 0.35, 0, 1),
              mlAdjustment: r.mlAdjustment || null
            })
          : 0;

      const match =
        room.settings.mode === MATCH_MODES.FREESTYLE
          ? identifyBestBreed(cleanFeatures)
          : computeBreedSimilarity(cleanFeatures, player.breedId);

      return {
        authenticity: verifiedAuth,
        breedSimilarity: match.similarity,
        matchedBreedId: match.breedId,
        verifiedByServer: true
      };
    }

    // Legacy fallback with physical envelope sanity bounds
    let authenticity = clamp(Number(telemetry.authenticity) || 0, 0, 1);
    let breedSimilarity = clamp(Number(telemetry.breedSimilarity) || 0, 0, 1);
    if (f0Hz > 0 && (f0Hz < 50 || f0Hz > 1300)) {
      authenticity *= 0.45;
      breedSimilarity *= 0.5;
    }
    const matchedBreedId = BREEDS[telemetry.matchedBreedId]
      ? telemetry.matchedBreedId
      : player.breedId;

    return {
      authenticity,
      breedSimilarity,
      matchedBreedId,
      verifiedByServer: false
    };
  }

  processBarkTelemetry(playerId, telemetry, nowMs = Date.now()) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    const volume = clamp(Number(telemetry.volume) || 0, 0, 1);
    const jawOpen = clamp(Number(telemetry.jawOpen) || 0, 0, 1);
    const f0Hz = clamp(Number(telemetry.f0Hz) || 0, 0, 2000);
    const durationMs = clamp(Number(telemetry.durationMs) || 0, 0, 5000);
    const isBarkBurst = Boolean(telemetry.isBarkBurst);
    const hint = typeof telemetry.hint === 'string' ? telemetry.hint.slice(0, 64) : '';

    const { authenticity, breedSimilarity, matchedBreedId } = this.verifyAcousticScores(
      room,
      player,
      telemetry
    );

    let matchEnded = false;
    let roundEnded = false;
    let pushDelta = 0;

    if (room.state === ROOM_STATES.FIGHTING) {
      const stats = player.stats;
      stats.lastAuthenticity = authenticity;
      stats.lastSimilarity = breedSimilarity;
      stats.lastMatchedBreedId = matchedBreedId;
      stats.lastHint = hint;

      if (volume >= 0.08 && authenticity >= 0.36) {
        const quality = authenticity * 0.45 + breedSimilarity * 0.55;
        const qualitySq = quality * quality;
        const volumeFactor = 0.85 + 0.15 * Math.sqrt(volume);
        const feverMult = room.feverActive ? FEVER_MULTIPLIER : 1.0;

        const burstCooldownOk = nowMs - stats.lastBurstAt >= 200;
        if (isBarkBurst && burstCooldownOk) {
          stats.lastBurstAt = nowMs;
          stats.barkCount += 1;
          stats.similaritySum += breedSimilarity;
          stats.similaritySamples += 1;

          const bMetric = this.metrics.byBreed[player.breedId];
          if (bMetric) {
            bMetric.similaritySum += breedSimilarity;
            bMetric.similaritySamples += 1;
          }

          if (breedSimilarity > stats.bestBarkSimilarity) {
            stats.bestBarkSimilarity = breedSimilarity;
            stats.bestMatchedBreedId = matchedBreedId;
          }

          stats.recentBurstTimestamps = stats.recentBurstTimestamps.filter(
            (t) => nowMs - t <= 1200
          );
          stats.recentBurstTimestamps.push(nowMs);

          const isSpamming = stats.recentBurstTimestamps.length > 4 && quality < 0.72;
          const spamPenalty = isSpamming ? 0.35 : 1.0;

          if (quality >= 0.62) {
            if (nowMs - stats.lastStrongBarkAt <= 2200) {
              stats.combo = Math.min(5, stats.combo + 1);
            } else {
              stats.combo = 1;
            }
            stats.lastStrongBarkAt = nowMs;
            stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
          } else if (nowMs - stats.lastStrongBarkAt > 2400) {
            stats.combo = 0;
          }

          const comboMult = 1 + stats.combo * 0.09;
          pushDelta = qualitySq * 9.5 * volumeFactor * comboMult * spamPenalty * feverMult;
          stats.totalPower += pushDelta;

          const dir = player.slot === 0 ? 1 : -1;
          room.balance = clamp(room.balance + dir * pushDelta, 0, 100);
        } else if (
          !isBarkBurst &&
          durationMs >= 240 &&
          (matchedBreedId === 'husky' || matchedBreedId === 'beagle') &&
          authenticity >= 0.52 &&
          nowMs - stats.lastSustainAt >= 240
        ) {
          stats.lastSustainAt = nowMs;
          pushDelta = qualitySq * 1.4 * volumeFactor * feverMult;
          stats.totalPower += pushDelta;
          const dir = player.slot === 0 ? 1 : -1;
          room.balance = clamp(room.balance + dir * pushDelta, 0, 100);
        }

        if (room.balance >= KO_BALANCE_THRESHOLD) {
          const endedSeries = this.concludeRound(room, 0, 'KO', nowMs);
          matchEnded = endedSeries;
          roundEnded = !endedSeries;
        } else if (room.balance <= 100 - KO_BALANCE_THRESHOLD) {
          const endedSeries = this.concludeRound(room, 1, 'KO', nowMs);
          matchEnded = endedSeries;
          roundEnded = !endedSeries;
        }
      }
    }

    return {
      room,
      slot: player.slot,
      matchEnded,
      roundEnded,
      pushDelta: Math.round(pushDelta * 10) / 10,
      broadcastBark: {
        slot: player.slot,
        volume,
        jawOpen,
        authenticity,
        breedSimilarity,
        matchedBreedId,
        f0Hz,
        isBarkBurst,
        feverActive: room.feverActive,
        pushDelta: Math.round(pushDelta * 10) / 10,
        hint
      }
    };
  }

  tick(nowMs = Date.now()) {
    const stateUpdates = [];
    const matchResults = [];

    for (const room of this.rooms.values()) {
      if (room.state === ROOM_STATES.COUNTDOWN) {
        const elapsed = (nowMs - room.phaseStartedAt) / 1000;
        const nextCountdown = Math.max(0, Math.ceil(COUNTDOWN_SECONDS - elapsed));
        if (elapsed >= COUNTDOWN_SECONDS) {
          room.state = ROOM_STATES.FIGHTING;
          room.phaseStartedAt = nowMs;
          room.remainingSeconds = room.settings.roundSeconds;
          room.countdownRemaining = 0;
          room.feverActive = false;
          stateUpdates.push(room);
        } else if (nextCountdown !== room.countdownRemaining) {
          room.countdownRemaining = nextCountdown;
          stateUpdates.push(room);
        }
      } else if (room.state === ROOM_STATES.ROUND_OVER) {
        const elapsed = (nowMs - room.phaseStartedAt) / 1000;
        if (elapsed >= ROUND_OVER_SECONDS) {
          room.roundNumber += 1;
          this.startCountdown(room, nowMs);
          stateUpdates.push(room);
        }
      } else if (room.state === ROOM_STATES.FIGHTING) {
        const elapsed = (nowMs - room.phaseStartedAt) / 1000;
        const nextRemaining = Math.max(0, Math.ceil(room.settings.roundSeconds - elapsed));

        for (const p of room.players) {
          if (p.stats.combo > 0 && nowMs - p.stats.lastStrongBarkAt > 2500) {
            p.stats.combo = 0;
          }
        }

        let dirty = false;
        if (
          !room.feverActive &&
          nextRemaining <= FEVER_TIME_SECONDS &&
          elapsed < room.settings.roundSeconds
        ) {
          room.feverActive = true;
          room.everReachedFever = true;
          dirty = true;
        }

        if (elapsed >= room.settings.roundSeconds) {
          const endedSeries = this.finishMatchByTimer(room, nowMs);
          stateUpdates.push(room);
          if (endedSeries) {
            matchResults.push(room);
          }
        } else if (nextRemaining !== room.remainingSeconds || dirty) {
          room.remainingSeconds = nextRemaining;
          stateUpdates.push(room);
        }
      }
      room.lastTickAt = nowMs;
    }

    return { stateUpdates, matchResults };
  }

  finishMatchByTimer(room, nowMs = Date.now()) {
    const p1 = room.players.find((p) => p.slot === 0);
    const p2 = room.players.find((p) => p.slot === 1);

    let winnerSlot = null;
    let reason = 'TIME';

    if (room.balance > 51.0) {
      winnerSlot = 0;
    } else if (room.balance < 49.0) {
      winnerSlot = 1;
    } else if (p1 && p2) {
      const p1Avg =
        p1.stats.similaritySamples > 0
          ? p1.stats.similaritySum / p1.stats.similaritySamples
          : 0;
      const p2Avg =
        p2.stats.similaritySamples > 0
          ? p2.stats.similaritySum / p2.stats.similaritySamples
          : 0;
      if (Math.abs(p1Avg - p2Avg) > 0.015) {
        winnerSlot = p1Avg > p2Avg ? 0 : 1;
        reason = 'SIMILARITY_TIEBREAK';
      } else if (Math.abs(p1.stats.bestBarkSimilarity - p2.stats.bestBarkSimilarity) > 0.02) {
        winnerSlot = p1.stats.bestBarkSimilarity > p2.stats.bestBarkSimilarity ? 0 : 1;
        reason = 'BEST_BARK_TIEBREAK';
      } else {
        winnerSlot = -1;
        reason = 'DRAW';
      }
    }

    return this.concludeRound(room, winnerSlot, reason, nowMs);
  }

  concludeRound(room, roundWinnerSlot, reason, nowMs = Date.now()) {
    room.feverActive = false;
    room.roundWinnerSlot = roundWinnerSlot;

    if (roundWinnerSlot === 0 || roundWinnerSlot === 1) {
      room.roundWins[roundWinnerSlot] += 1;
    }

    if (room.settings.seriesType === 'bo3') {
      const needed = 2;
      const p1WonSeries = room.roundWins[0] >= needed;
      const p2WonSeries = room.roundWins[1] >= needed;
      const outOfRounds = room.roundNumber >= room.totalRounds;

      if (!p1WonSeries && !p2WonSeries && !outOfRounds) {
        room.state = ROOM_STATES.ROUND_OVER;
        room.phaseStartedAt = nowMs;
        room.winReason = reason;
        if (reason === 'KO') {
          room.balance = roundWinnerSlot === 0 ? 100 : 0;
        }
        return false; // Series continues!
      }

      let seriesWinner = -1;
      if (room.roundWins[0] > room.roundWins[1]) seriesWinner = 0;
      else if (room.roundWins[1] > room.roundWins[0]) seriesWinner = 1;
      else if (roundWinnerSlot === 0 || roundWinnerSlot === 1) seriesWinner = roundWinnerSlot;

      this.finishMatch(room, seriesWinner, reason);
      return true;
    }

    this.finishMatch(room, roundWinnerSlot, reason);
    return true;
  }

  finishMatch(room, winnerSlot, reason) {
    room.state = ROOM_STATES.FINISHED;
    room.feverActive = false;
    room.winnerSlot = winnerSlot;
    room.winReason = reason;
    if (reason === 'KO') {
      room.balance = winnerSlot === 0 ? 100 : 0;
    }

    this.metrics.matchesFinished += 1;
    if (reason === 'KO') this.metrics.koWins += 1;
    else if (winnerSlot === -1) this.metrics.draws += 1;
    else this.metrics.timeWins += 1;

    for (const p of room.players) {
      const bm = this.metrics.byBreed[p.breedId];
      if (bm) {
        bm.roundsPlayed += 1;
        if (p.slot === winnerSlot) bm.wins += 1;
      }
    }
  }

  getMetrics() {
    const breedStats = {};
    for (const [id, data] of Object.entries(this.metrics.byBreed)) {
      breedStats[id] = {
        roundsPlayed: data.roundsPlayed,
        wins: data.wins,
        winRate: data.roundsPlayed > 0 ? Math.round((data.wins / data.roundsPlayed) * 100) : 0,
        avgSimilarity:
          data.similaritySamples > 0
            ? Math.round((data.similaritySum / data.similaritySamples) * 100)
            : 0
      };
    }

    return {
      activeRooms: this.rooms.size,
      roomsCreated: this.metrics.roomsCreated,
      matchesStarted: this.metrics.matchesStarted,
      matchesFinished: this.metrics.matchesFinished,
      koWins: this.metrics.koWins,
      timeWins: this.metrics.timeWins,
      draws: this.metrics.draws,
      disconnects: this.metrics.disconnects,
      rejoins: this.metrics.rejoins,
      breeds: breedStats
    };
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      state: room.state,
      settings: { ...room.settings },
      roundNumber: room.roundNumber,
      totalRounds: room.totalRounds,
      roundWins: [...room.roundWins],
      roundWinnerSlot: room.roundWinnerSlot,
      rematchVotes: [...room.rematchVotes],
      balance: Math.round(room.balance * 10) / 10,
      feverActive: Boolean(room.feverActive),
      everReachedFever: Boolean(room.everReachedFever),
      countdownRemaining: room.countdownRemaining,
      remainingSeconds: room.remainingSeconds,
      winnerSlot: room.winnerSlot,
      winReason: room.winReason,
      spectatorCount: room.spectators.length,
      spectators: room.spectators.map((s) => ({ id: s.id, name: s.name })),
      players: room.players.map((p) => {
        const avgSimilarity =
          p.stats.similaritySamples > 0
            ? p.stats.similaritySum / p.stats.similaritySamples
            : 0;
        return {
          id: p.id,
          slot: p.slot,
          name: p.name,
          breedId: p.breedId,
          accessoryId: p.accessoryId || 'none',
          ready: p.ready,
          connected: p.connected !== false,
          isHost: p.id === room.hostId,
          stats: {
            totalPower: Math.round(p.stats.totalPower),
            barkCount: p.stats.barkCount,
            bestBarkSimilarity: Math.round(p.stats.bestBarkSimilarity * 100),
            bestMatchedBreedId: p.stats.bestMatchedBreedId || p.breedId,
            avgSimilarity: Math.round(avgSimilarity * 100),
            combo: p.stats.combo,
            maxCombo: p.stats.maxCombo,
            lastSimilarity: Math.round(p.stats.lastSimilarity * 100),
            lastAuthenticity: Math.round(p.stats.lastAuthenticity * 100),
            lastMatchedBreedId: p.stats.lastMatchedBreedId || p.breedId,
            lastHint: p.stats.lastHint
          }
        };
      })
    };
  }
}
