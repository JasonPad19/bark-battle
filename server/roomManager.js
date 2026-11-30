import { BREEDS } from '../shared/breeds.js';
import {
  COUNTDOWN_SECONDS,
  DEFAULT_ROUND_SECONDS,
  KO_BALANCE_THRESHOLD,
  MATCH_MODES,
  ROOM_STATES
} from '../shared/protocol.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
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
    lastStrongBarkAt: 0,
    lastBurstAt: 0,
    recentBurstTimestamps: [],
    lastSustainAt: 0,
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

  createRoom(playerId, { name, breedId } = {}) {
    this.leaveCurrentRoom(playerId);
    const code = this.generateRoomCode();
    const validBreed = BREEDS[breedId] ? breedId : 'pomeranian';

    const room = {
      code,
      hostId: playerId,
      state: ROOM_STATES.LOBBY,
      settings: {
        mode: MATCH_MODES.BREED_TARGET,
        roundSeconds: DEFAULT_ROUND_SECONDS
      },
      players: [
        {
          id: playerId,
          slot: 0,
          name: (name || 'Player 1').trim().slice(0, 18) || 'Player 1',
          breedId: validBreed,
          ready: false,
          connected: true,
          stats: createEmptyPlayerStats()
        }
      ],
      balance: 50,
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

  joinRoom(playerId, codeInput, { name, breedId } = {}) {
    const code = String(codeInput || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { error: `Room "${code}" not found.` };
    }

    const existing = room.players.find((p) => p.id === playerId);
    if (existing) {
      return { room };
    }

    if (room.players.length >= 2) {
      return { error: `Room "${code}" is already full (2/2 players).` };
    }

    if (room.state === ROOM_STATES.FIGHTING || room.state === ROOM_STATES.COUNTDOWN) {
      return { error: `Room "${code}" is currently in a match.` };
    }

    this.leaveCurrentRoom(playerId);

    const usedSlot = room.players[0]?.slot ?? -1;
    const slot = usedSlot === 0 ? 1 : 0;
    const defaultBreed = slot === 0 ? 'pomeranian' : 'shiba';
    const validBreed = BREEDS[breedId] ? breedId : defaultBreed;

    room.players.push({
      id: playerId,
      slot,
      name: (name || `Player ${slot + 1}`).trim().slice(0, 18) || `Player ${slot + 1}`,
      breedId: validBreed,
      ready: false,
      connected: true,
      stats: createEmptyPlayerStats()
    });

    room.players.sort((a, b) => a.slot - b.slot);
    this.playerRoom.set(playerId, code);
    return { room };
  }

  leaveCurrentRoom(playerId) {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;

    this.playerRoom.delete(playerId);
    const room = this.rooms.get(code);
    if (!room) return null;

    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(code);
      return null;
    }

    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
    }

    if (room.state !== ROOM_STATES.LOBBY) {
      room.state = ROOM_STATES.LOBBY;
      room.balance = 50;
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

  updatePlayer(playerId, { name, breedId } = {}) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (room.state !== ROOM_STATES.LOBBY && room.state !== ROOM_STATES.FINISHED) {
      return { error: 'Cannot change fighter during an active battle.' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Player not found.' };

    if (typeof name === 'string' && name.trim()) {
      player.name = name.trim().slice(0, 18);
    }
    if (breedId && BREEDS[breedId]) {
      player.breedId = breedId;
      player.ready = false;
    }
    return { room };
  }

  setSettings(playerId, { mode, roundSeconds } = {}) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return { error: 'Not in a room.' };
    if (room.state !== ROOM_STATES.LOBBY) {
      return { error: 'Settings can only be changed in the lobby.' };
    }
    if (mode === MATCH_MODES.BREED_TARGET || mode === MATCH_MODES.FREESTYLE) {
      room.settings.mode = mode;
    }
    if ([20, 30, 45].includes(Number(roundSeconds))) {
      room.settings.roundSeconds = Number(roundSeconds);
      room.remainingSeconds = room.settings.roundSeconds;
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
    if (!player) return { error: 'Player not found.' };

    player.ready = Boolean(ready);

    if (room.players.length === 2 && room.players.every((p) => p.ready)) {
      this.startCountdown(room, nowMs);
    }
    return { room };
  }

  startCountdown(room, nowMs = Date.now()) {
    room.state = ROOM_STATES.COUNTDOWN;
    room.balance = 50;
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
    room.state = ROOM_STATES.LOBBY;
    room.balance = 50;
    room.winnerSlot = null;
    room.winReason = null;
    room.remainingSeconds = room.settings.roundSeconds;
    for (const p of room.players) {
      p.ready = false;
      p.stats = createEmptyPlayerStats();
    }
    return { room };
  }

  processBarkTelemetry(playerId, telemetry, nowMs = Date.now()) {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    const volume = clamp(Number(telemetry.volume) || 0, 0, 1);
    const jawOpen = clamp(Number(telemetry.jawOpen) || 0, 0, 1);
    const authenticity = clamp(Number(telemetry.authenticity) || 0, 0, 1);
    const breedSimilarity = clamp(Number(telemetry.breedSimilarity) || 0, 0, 1);
    const f0Hz = clamp(Number(telemetry.f0Hz) || 0, 0, 2000);
    const durationMs = clamp(Number(telemetry.durationMs) || 0, 0, 5000);
    const matchedBreedId = BREEDS[telemetry.matchedBreedId]
      ? telemetry.matchedBreedId
      : player.breedId;
    const isBarkBurst = Boolean(telemetry.isBarkBurst);
    const hint = typeof telemetry.hint === 'string' ? telemetry.hint.slice(0, 64) : '';

    let matchEnded = false;
    let pushDelta = 0;

    if (room.state === ROOM_STATES.FIGHTING) {
      const stats = player.stats;
      stats.lastAuthenticity = authenticity;
      stats.lastSimilarity = breedSimilarity;
      stats.lastMatchedBreedId = matchedBreedId;
      stats.lastHint = hint;

      // Require minimum bark authenticity >= 0.36 so non-dog speech/noise doesn't score
      if (volume >= 0.08 && authenticity >= 0.36) {
        const quality = authenticity * 0.45 + breedSimilarity * 0.55;
        // Quality-squared curve: accurate dog barks (~0.85+) dramatically beat mediocre noise (~0.45)
        const qualitySq = quality * quality;
        // Mic-gain normalization: loud mics cannot overpower cleaner imitations
        const volumeFactor = 0.85 + 0.15 * Math.sqrt(volume);

        const burstCooldownOk = nowMs - stats.lastBurstAt >= 200;
        if (isBarkBurst && burstCooldownOk) {
          stats.lastBurstAt = nowMs;
          stats.barkCount += 1;
          stats.similaritySum += breedSimilarity;
          stats.similaritySamples += 1;

          if (breedSimilarity > stats.bestBarkSimilarity) {
            stats.bestBarkSimilarity = breedSimilarity;
            stats.bestMatchedBreedId = matchedBreedId;
          }

          stats.recentBurstTimestamps = stats.recentBurstTimestamps.filter(
            (t) => nowMs - t <= 1200
          );
          stats.recentBurstTimestamps.push(nowMs);

          // Anti-spam fatigue if firing rapid low-quality bursts
          const isSpamming = stats.recentBurstTimestamps.length > 4 && quality < 0.72;
          const spamPenalty = isSpamming ? 0.35 : 1.0;

          if (quality >= 0.62) {
            if (nowMs - stats.lastStrongBarkAt <= 2200) {
              stats.combo = Math.min(5, stats.combo + 1);
            } else {
              stats.combo = 1;
            }
            stats.lastStrongBarkAt = nowMs;
          } else if (nowMs - stats.lastStrongBarkAt > 2400) {
            stats.combo = 0;
          }

          const comboMult = 1 + stats.combo * 0.09;
          pushDelta = qualitySq * 9.5 * volumeFactor * comboMult * spamPenalty;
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
          // Sustained howl credit exclusively for sustained-howl breeds
          stats.lastSustainAt = nowMs;
          pushDelta = qualitySq * 1.4 * volumeFactor;
          stats.totalPower += pushDelta;
          const dir = player.slot === 0 ? 1 : -1;
          room.balance = clamp(room.balance + dir * pushDelta, 0, 100);
        }

        if (room.balance >= KO_BALANCE_THRESHOLD) {
          this.finishMatch(room, 0, 'KO');
          matchEnded = true;
        } else if (room.balance <= 100 - KO_BALANCE_THRESHOLD) {
          this.finishMatch(room, 1, 'KO');
          matchEnded = true;
        }
      }
    }

    return {
      room,
      slot: player.slot,
      matchEnded,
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
          stateUpdates.push(room);
        } else if (nextCountdown !== room.countdownRemaining) {
          room.countdownRemaining = nextCountdown;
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

        if (elapsed >= room.settings.roundSeconds) {
          this.finishMatchByTimer(room);
          stateUpdates.push(room);
          matchResults.push(room);
        } else if (nextRemaining !== room.remainingSeconds) {
          room.remainingSeconds = nextRemaining;
          stateUpdates.push(room);
        }
      }
      room.lastTickAt = nowMs;
    }

    return { stateUpdates, matchResults };
  }

  finishMatchByTimer(room) {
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

    this.finishMatch(room, winnerSlot, reason);
  }

  finishMatch(room, winnerSlot, reason) {
    room.state = ROOM_STATES.FINISHED;
    room.winnerSlot = winnerSlot;
    room.winReason = reason;
    if (reason === 'KO') {
      room.balance = winnerSlot === 0 ? 100 : 0;
    }
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      state: room.state,
      settings: { ...room.settings },
      balance: Math.round(room.balance * 10) / 10,
      countdownRemaining: room.countdownRemaining,
      remainingSeconds: room.remainingSeconds,
      winnerSlot: room.winnerSlot,
      winReason: room.winReason,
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
          ready: p.ready,
          stats: {
            totalPower: Math.round(p.stats.totalPower),
            barkCount: p.stats.barkCount,
            bestBarkSimilarity: Math.round(p.stats.bestBarkSimilarity * 100),
            bestMatchedBreedId: p.stats.bestMatchedBreedId || p.breedId,
            avgSimilarity: Math.round(avgSimilarity * 100),
            combo: p.stats.combo,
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
