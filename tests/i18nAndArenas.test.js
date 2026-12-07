import { describe, expect, it } from 'vitest';
import { ARENAS, ARENA_LIST } from '../shared/arenas.js';
import { TRANSLATIONS, LANG_ORDER, tr } from '../src/i18n/translations.js';

describe('Arenas & Multi-Language Translations (BB-017, BB-018)', () => {
  it('defines 3 distinct 3D arena stage themes with 4-stop sky gradients and palettes', () => {
    expect(ARENA_LIST).toHaveLength(3);
    expect(Object.keys(ARENAS)).toEqual(['plaza', 'izakaya', 'harbour']);
    for (const arena of ARENA_LIST) {
      expect(arena.skyStops).toHaveLength(4);
      expect(typeof arena.groundColor).toBe('string');
      expect(typeof arena.fogColor).toBe('string');
      expect(typeof arena.sunColor).toBe('number');
    }
  });

  it('provides complete EN, ZH, and JA translations for all UI keys', () => {
    expect(LANG_ORDER).toEqual(['en', 'zh', 'ja']);
    const enKeys = Object.keys(TRANSLATIONS.en);
    for (const lang of LANG_ORDER) {
      for (const key of enKeys) {
        const val = tr(lang, key);
        expect(typeof val).toBe('string');
        expect(val.length).toBeGreaterThan(0);
      }
    }
  });
});
