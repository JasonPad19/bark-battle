import { describe, expect, it } from 'vitest';
import { BREEDS } from '../shared/breeds.js';
import { RoomManager } from '../server/roomManager.js';
import { MATCH_MODES, ROOM_STATES } from '../shared/protocol.js';

describe('RoomManager', () => {
  it('creates rooms with accessories, joins up to 2 fighters, and locks settings to host', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', {
      name: 'Alice',
      breedId: 'pomeranian',
      accessoryId: 'wizard',
      sessionToken: 'tok_1'
    });
    expect(room.code).toHaveLength(5);
    expect(room.players[0].accessoryId).toBe('wizard');

    const joinRes = mgr.joinRoom('p2', room.code, {
      name: 'Bob',
      breedId: 'shiba',
      accessoryId: 'crown',
      sessionToken: 'tok_2'
    });
    expect(joinRes.error).toBeUndefined();
    expect(joinRes.role).toBe('player');
    expect(room.players).toHaveLength(2);
    expect(room.players[1].accessoryId).toBe('crown');

    // Non-host cannot mutate settings once 2 fighters exist
    const nonHostSettings = mgr.setSettings('p2', { roundSeconds: 45 });
    expect(nonHostSettings.error).toMatch(/host/i);

    const hostSettings = mgr.setSettings('p1', { roundSeconds: 45, allowTapBark: true });
    expect(hostSettings.error).toBeUndefined();
    expect(room.settings.roundSeconds).toBe(45);
    expect(room.settings.allowTapBark).toBe(true);

    // 3rd player without allowSpectator gets room full error
    const thirdDenied = mgr.joinRoom('p3', room.code, { name: 'Eve' });
    expect(thirdDenied.error).toMatch(/full/i);

    // 3rd player with allowSpectator joins as live spectator
    const thirdSpec = mgr.joinRoom('p3', room.code, {
      name: 'Eve',
      allowSpectator: true,
      sessionToken: 'tok_3'
    });
    expect(thirdSpec.error).toBeUndefined();
    expect(thirdSpec.role).toBe('spectator');
    expect(room.spectators).toHaveLength(1);

    mgr.setReady('p1', true, 1000);
    expect(room.state).toBe(ROOM_STATES.LOBBY);
    mgr.setReady('p2', true, 1000);
    expect(room.state).toBe(ROOM_STATES.COUNTDOWN);

    mgr.tick(4150);
    expect(room.state).toBe(ROOM_STATES.FIGHTING);
  });

  it('rejects low-authenticity noise and applies 1.5x Fever Time multiplier in final 10s', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', breedId: 'pomeranian' });
    mgr.joinRoom('p2', room.code, { name: 'Bob', breedId: 'shiba' });
    mgr.setSettings('p1', { mode: MATCH_MODES.BREED_TARGET, roundSeconds: 30 });
    mgr.setReady('p1', true, 1000);
    mgr.setReady('p2', true, 1000);
    mgr.tick(4100); // Fighting starts at 4100ms

    // Low-authenticity noise does not move bar
    mgr.processBarkTelemetry(
      'p2',
      {
        volume: 0.95,
        jawOpen: 0.9,
        authenticity: 0.31,
        breedSimilarity: 0.7,
        matchedBreedId: 'shiba',
        isBarkBurst: true
      },
      4400
    );
    expect(room.balance).toBe(50);

    // Normal bark before Fever Time
    const normalRes = mgr.processBarkTelemetry(
      'p1',
      {
        volume: 0.7,
        jawOpen: 0.85,
        authenticity: 0.9,
        breedSimilarity: 0.9,
        matchedBreedId: 'pomeranian',
        isBarkBurst: true
      },
      5000
    );
    const normalPush = normalRes.pushDelta;
    expect(normalPush).toBeGreaterThan(5);
    expect(room.feverActive).toBe(false);

    // Advance into last 10s (elapsed = 21s => remaining = 9s <= 10s)
    mgr.tick(4100 + 21000);
    expect(room.feverActive).toBe(true);
    expect(room.everReachedFever).toBe(true);

    // Identical first-combo bark in Fever should push ~1.5x (or more with combo)
    const feverRes = mgr.processBarkTelemetry(
      'p2',
      {
        volume: 0.7,
        jawOpen: 0.85,
        authenticity: 0.9,
        breedSimilarity: 0.9,
        matchedBreedId: 'shiba',
        isBarkBurst: true
      },
      4100 + 21300
    );
    expect(feverRes.pushDelta).toBeGreaterThan(normalPush * 1.4);
  });

  it('supports rate-limited emotes, spectator cheers, disconnect/rejoin, and clean leave', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', sessionToken: 'tok_a' });
    mgr.joinRoom('p2', room.code, { name: 'Bob', sessionToken: 'tok_b' });
    mgr.joinRoom('s1', room.code, { name: 'Viewer', allowSpectator: true, sessionToken: 'tok_s' });

    const em1 = mgr.recordEmote('p1', 'haha', 1000);
    expect(em1.event.emoji).toBe('😂');
    const emSpam = mgr.recordEmote('p1', 'alpha', 1500);
    expect(emSpam.rateLimited).toBe(true);

    const ch1 = mgr.recordCheer('s1', '🔥', 1000);
    expect(ch1.event.isSpectator).toBe(true);
    const chSpam = mgr.recordCheer('s1', '🔥', 1200);
    expect(chSpam.rateLimited).toBe(true);

    // Disconnect p2 -> markDisconnected keeps slot -> rejoin restores with new socket ID
    const disc = mgr.markDisconnected('p2');
    expect(disc.isFighter).toBe(true);
    expect(room.players[1].connected).toBe(false);

    const rejoin = mgr.rejoinRoom('p2_new', room.code, 'tok_b');
    expect(rejoin.error).toBeUndefined();
    expect(rejoin.oldId).toBe('p2');
    expect(room.players[1].id).toBe('p2_new');
    expect(room.players[1].connected).toBe(true);

    // Explicit leave removes player cleanly
    mgr.leaveCurrentRoom('s1');
    expect(room.spectators).toHaveLength(0);
    mgr.leaveCurrentRoom('p2_new');
    expect(room.players).toHaveLength(1);
    mgr.leaveCurrentRoom('p1');
    expect(mgr.rooms.has(room.code)).toBe(false);
  });

  it('declares winner on timer end and resets cleanly on rematch', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', breedId: 'husky' });
    mgr.joinRoom('p2', room.code, { name: 'Bob', breedId: 'bulldog' });
    mgr.setSettings('p1', { roundSeconds: 20 });
    mgr.setReady('p1', true, 1000);
    mgr.setReady('p2', true, 1000);
    mgr.tick(4100);

    mgr.processBarkTelemetry(
      'p2',
      {
        volume: 0.7,
        jawOpen: 0.85,
        authenticity: 0.88,
        breedSimilarity: 0.9,
        matchedBreedId: 'bulldog',
        isBarkBurst: true
      },
      5000
    );

    const { matchResults } = mgr.tick(25000);
    expect(matchResults).toHaveLength(1);
    expect(room.state).toBe(ROOM_STATES.FINISHED);
    expect(room.winnerSlot).toBe(1);

    mgr.rematch('p1');
    expect(room.state).toBe(ROOM_STATES.LOBBY);
    expect(room.balance).toBe(50);
    expect(room.players.every((p) => !p.ready)).toBe(true);
  });

  it('verifies acoustic features server-side and rejects inflated breedSimilarity claims', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'P1', breedId: 'pomeranian' });
    mgr.joinRoom('p2', room.code, { name: 'P2', breedId: 'bulldog' });
    mgr.setReady('p1', true, 1000);
    mgr.setReady('p2', true, 1000);
    mgr.tick(4100);

    // P1 sends deep Bulldog-like features while pretending breedSimilarity: 0.99 for Pomeranian
    const res = mgr.processBarkTelemetry(
      'p1',
      {
        volume: 0.72,
        jawOpen: 0.85,
        authenticity: 0.99,
        breedSimilarity: 0.99,
        matchedBreedId: 'pomeranian',
        isBarkBurst: true,
        features: {
          f0Hz: 145,
          centroidHz: 620,
          durationMs: 280,
          roughness: 0.78,
          cadenceHz: 3,
          pitchGlide: 0.4
        },
        rawSignal: {
          rms: 0.18,
          harmonicity: 0.7,
          spectralFlatness: 0.22,
          zcr: 0.06,
          attackSharpness: 0.75,
          spectralFlux: 0.55
        }
      },
      5000
    );

    expect(res.broadcastBark.breedSimilarity).toBeLessThan(0.55);
    expect(res.broadcastBark.authenticity).toBeGreaterThan(0.5);
  });

  it('runs Best-of-3 series with ROUND_OVER transitions, Roulette mode, arena theme, voteRematch, and metrics', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', breedId: 'shiba' });
    mgr.joinRoom('p2', room.code, { name: 'Bob', breedId: 'husky' });
    mgr.setSettings('p1', {
      mode: MATCH_MODES.ROULETTE,
      seriesType: 'bo3',
      arenaTheme: 'izakaya',
      roundSeconds: 20
    });
    expect(room.settings.arenaTheme).toBe('izakaya');
    expect(room.settings.seriesType).toBe('bo3');

    mgr.setReady('p1', true, 1000);
    mgr.setReady('p2', true, 1000);
    expect(BREEDS[room.players[0].breedId]).toBeDefined();
    expect(BREEDS[room.players[1].breedId]).toBeDefined();
    mgr.tick(4100);

    // Round 1 KO by p1 (6 bursts from 50 -> >= 98)
    for (let i = 0; i < 6; i++) {
      mgr.processBarkTelemetry(
        'p1',
        { volume: 0.9, jawOpen: 0.95, authenticity: 0.94, breedSimilarity: 0.95, isBarkBurst: true },
        5000 + i * 450
      );
    }
    expect(room.state).toBe(ROOM_STATES.ROUND_OVER);
    expect(room.roundWins[0]).toBe(1);

    // Advance past ROUND_OVER_SECONDS (3s) -> Round 2 countdown
    mgr.tick(11000);
    expect(room.state).toBe(ROOM_STATES.COUNTDOWN);
    expect(room.roundNumber).toBe(2);
    mgr.tick(14200);
    expect(room.state).toBe(ROOM_STATES.FIGHTING);

    // Round 2 KO by p1 -> Series FINISHED (2-0)
    for (let i = 0; i < 6; i++) {
      mgr.processBarkTelemetry(
        'p1',
        { volume: 0.9, jawOpen: 0.95, authenticity: 0.94, breedSimilarity: 0.95, isBarkBurst: true },
        14600 + i * 450
      );
    }
    expect(room.state).toBe(ROOM_STATES.FINISHED);
    expect(room.winnerSlot).toBe(0);

    // Rematch vote flow: 1/2 stays finished, 2/2 returns to lobby
    const v1 = mgr.voteRematch('p1');
    expect(v1.readyToLobby).toBe(false);
    expect(room.rematchVotes).toEqual(['p1']);
    const v2 = mgr.voteRematch('p2');
    expect(v2.readyToLobby).toBe(true);
    expect(room.state).toBe(ROOM_STATES.LOBBY);

    const metrics = mgr.getMetrics();
    expect(metrics.matchesFinished).toBeGreaterThanOrEqual(1);
    expect(metrics.activeRooms).toBe(1);
  });
});

