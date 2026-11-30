import { describe, expect, it } from 'vitest';
import { RoomManager } from '../server/roomManager.js';
import { MATCH_MODES, ROOM_STATES } from '../shared/protocol.js';

describe('RoomManager', () => {
  it('creates rooms, joins up to 2 players, and starts countdown when both ready', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', breedId: 'pomeranian' });
    expect(room.code).toHaveLength(5);
    expect(room.players).toHaveLength(1);

    const joinRes = mgr.joinRoom('p2', room.code, { name: 'Bob', breedId: 'shiba' });
    expect(joinRes.error).toBeUndefined();
    expect(room.players).toHaveLength(2);

    const third = mgr.joinRoom('p3', room.code, { name: 'Eve' });
    expect(third.error).toMatch(/full/i);

    mgr.setReady('p1', true, 1000);
    expect(room.state).toBe(ROOM_STATES.LOBBY);

    mgr.setReady('p2', true, 1000);
    expect(room.state).toBe(ROOM_STATES.COUNTDOWN);

    // Advance 3.1s -> FIGHTING
    mgr.tick(4150);
    expect(room.state).toBe(ROOM_STATES.FIGHTING);
  });

  it('pushes tug-of-war balance toward the player with authentic dog-like barks', () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom('p1', { name: 'Alice', breedId: 'pomeranian' });
    mgr.joinRoom('p2', room.code, { name: 'Bob', breedId: 'shiba' });
    mgr.setSettings('p1', { mode: MATCH_MODES.BREED_TARGET, roundSeconds: 30 });
    mgr.setReady('p1', true, 1000);
    mgr.setReady('p2', true, 1000);
    mgr.tick(4100);

    // P1 lands a great Pomeranian bark burst
    mgr.processBarkTelemetry(
      'p1',
      {
        volume: 0.75,
        jawOpen: 0.85,
        authenticity: 0.9,
        breedSimilarity: 0.92,
        matchedBreedId: 'pomeranian',
        isBarkBurst: true
      },
      4500
    );
    expect(room.balance).toBeGreaterThan(54);

    // P2 emits noisy non-dog breath (low authenticity) -> should not move bar
    const prevBalance = room.balance;
    mgr.processBarkTelemetry(
      'p2',
      {
        volume: 0.95,
        jawOpen: 0.9,
        authenticity: 0.1,
        breedSimilarity: 0.2,
        matchedBreedId: 'shiba',
        isBarkBurst: true
      },
      4600
    );
    expect(room.balance).toBe(prevBalance);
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
        volume: 0.8,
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
});
