import { describe, expect, it } from 'vitest';
import {
  buildBragCardText,
  computeMatchSuperlatives,
  loadProfile,
  recordMatchOutcome
} from '../src/state/profileStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('profileStore', () => {
  it('tracks wins, streaks, breeds, and unlocks milestones properly', () => {
    const store = createMemoryStorage();
    const initial = loadProfile(store);
    expect(initial.wins).toBe(0);

    const r1 = recordMatchOutcome(
      {
        won: true,
        isKo: true,
        breedId: 'shiba',
        bestBarkSimilarity: 89,
        maxCombo: 5,
        reachedFever: true
      },
      store
    );
    expect(r1.profile.wins).toBe(1);
    expect(r1.profile.winStreak).toBe(1);
    expect(r1.newlyUnlocked.map((a) => a.id)).toEqual(
      expect.arrayContaining(['first_win', 'purebred_85', 'ko_alpha', 'combo_5', 'fever_clutch'])
    );

    recordMatchOutcome({ won: false, breedId: 'pomeranian' }, store);
    const r3 = recordMatchOutcome({ won: true, breedId: 'husky' }, store);
    expect(r3.profile.winStreak).toBe(1);
    expect(r3.profile.bestWinStreak).toBe(1);
    expect(r3.profile.unlockedAchievements).toContain('pack_explorer');
  });

  it('computes match superlatives and shareable brag cards', () => {
    const room = {
      code: 'ABC12',
      balance: 74,
      winnerSlot: 0,
      winReason: 'TIME',
      everReachedFever: true,
      players: [
        {
          slot: 0,
          name: 'Alice',
          breedId: 'pomeranian',
          stats: {
            avgSimilarity: 84,
            bestBarkSimilarity: 93,
            bestMatchedBreedId: 'pomeranian',
            barkCount: 14,
            maxCombo: 4
          }
        },
        {
          slot: 1,
          name: 'Bob',
          breedId: 'bulldog',
          stats: {
            avgSimilarity: 71,
            bestBarkSimilarity: 78,
            bestMatchedBreedId: 'bulldog',
            barkCount: 19,
            maxCombo: 2
          }
        }
      ]
    };

    const awards = computeMatchSuperlatives(room);
    expect(awards.map((a) => a.title)).toEqual(
      expect.arrayContaining(['Purebred Peak', 'Relentless Barker', 'Combo Demon', 'Fever Survivor'])
    );

    const brag = buildBragCardText(room, 0);
    expect(brag).toContain('Alice (Pomeranian) WINS!');
    expect(brag).toContain('93% peak');
  });
});
