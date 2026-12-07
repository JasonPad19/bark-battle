import { describe, expect, it } from 'vitest';
import { BREEDS, BREED_LIST, computeBreedSimilarity, computeCanineAuthenticity, identifyBestBreed } from '../shared/breeds.js';
import { computeSpectralFlux, computeSpectralStats, estimatePitchAndHarmonicity } from '../src/audio/barkAnalyzer.js';

function synthVibratoGlideBark({
  f0Start,
  f0End,
  durationSec = 0.22,
  sampleRate = 44100,
  harmonics = 4,
  roughnessMix = 0.05
}) {
  const len = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const progress = i / len;
    const freq = f0Start + (f0End - f0Start) * progress + Math.sin(progress * Math.PI * 3) * 14;
    phase += (2 * Math.PI * freq) / sampleRate;
    const env = Math.sin(Math.PI * Math.pow(progress, 0.72));
    let val = 0;
    for (let h = 1; h <= harmonics; h++) {
      val += (1 / Math.pow(h, 0.9)) * Math.sin(phase * h);
    }
    const growl = roughnessMix * Math.sin(2 * Math.PI * 36 * (i / sampleRate)) * (Math.sin(phase * 1.5));
    samples[i] = (val * 0.28 + growl) * env;
  }
  return samples;
}

describe('Adversarial Acoustic Corpus (BB-014)', () => {
  it('scores all 6 breeds highest on their own signature acoustic profiles across 18 corpus samples', () => {
    let matches = 0;
    let total = 0;

    for (const breed of BREED_LIST) {
      const p = breed.acousticProfile;
      for (const offsetFactor of [0.94, 1.0, 1.06]) {
        total += 1;
        const sampleFeatures = {
          f0Hz: p.f0Target * offsetFactor,
          centroidHz: p.centroidTarget * (2 - offsetFactor),
          durationMs: p.durationTarget,
          roughness: p.roughnessTarget,
          cadenceHz: p.cadenceTarget,
          pitchGlide: p.pitchGlideTarget
        };
        const targetResult = computeBreedSimilarity(sampleFeatures, breed.id);
        const bestResult = identifyBestBreed(sampleFeatures);
        expect(targetResult.similarity).toBeGreaterThanOrEqual(0.84);
        if (bestResult.breedId === breed.id) {
          matches += 1;
        }
      }
    }

    expect(matches / total).toBeGreaterThanOrEqual(0.9);
  });

  it('correctly extracts pitch & harmonicity for vibrato/glide canine waveforms across 6 breed frequencies', () => {
    const cases = [
      { id: 'chihuahua', f0Start: 590, f0End: 510 },
      { id: 'pomeranian', f0Start: 510, f0End: 430 },
      { id: 'corgi', f0Start: 400, f0End: 330 },
      { id: 'shiba', f0Start: 420, f0End: 340 },
      { id: 'husky', f0Start: 300, f0End: 245 },
      { id: 'bulldog', f0Start: 165, f0End: 135 }
    ];

    for (const c of cases) {
      const wave = synthVibratoGlideBark({
        f0Start: c.f0Start,
        f0End: c.f0End,
        roughnessMix: c.id === 'bulldog' ? 0.16 : 0.04
      });
      const slice = wave.subarray(1200, 3248);
      const { f0Hz, harmonicity } = estimatePitchAndHarmonicity(slice, 44100);
      const midF0 = (c.f0Start + c.f0End) / 2;
      expect(f0Hz).toBeGreaterThan(midF0 * 0.72);
      expect(f0Hz).toBeLessThan(midF0 * 1.28);
      expect(harmonicity).toBeGreaterThan(0.55);
    }
  });

  it('rejects steady monotone sine waves, flat wind noise, and ML-flagged speech relative to real canine barks', () => {
    const canineBark = computeCanineAuthenticity({
      rms: 0.24,
      harmonicity: 0.79,
      centroidHz: 1180,
      spectralFlatness: 0.17,
      zcr: 0.09,
      durationMs: 185,
      pitchGlide: 0.65,
      attackSharpness: 0.85,
      spectralFlux: 0.62,
      mlAdjustment: { dogScore: 0.34, speechScore: 0.04 }
    });

    const steadyHum = computeCanineAuthenticity({
      rms: 0.18,
      harmonicity: 0.45,
      centroidHz: 140,
      spectralFlatness: 0.08,
      zcr: 0.02,
      durationMs: 2400,
      pitchGlide: 0.02,
      attackSharpness: 0.05,
      spectralFlux: 0.02,
      mlAdjustment: { dogScore: 0.01, speechScore: 0.22 }
    });

    const windNoise = computeCanineAuthenticity({
      rms: 0.2,
      harmonicity: 0.08,
      centroidHz: 4600,
      spectralFlatness: 0.94,
      zcr: 0.41,
      durationMs: 320,
      pitchGlide: 0.04,
      attackSharpness: 0.2,
      spectralFlux: 0.08
    });

    const humanSpeech = computeCanineAuthenticity({
      rms: 0.2,
      harmonicity: 0.64,
      centroidHz: 920,
      spectralFlatness: 0.24,
      zcr: 0.07,
      durationMs: 650,
      pitchGlide: 0.2,
      attackSharpness: 0.3,
      spectralFlux: 0.15,
      mlAdjustment: { dogScore: 0.01, speechScore: 0.82 }
    });

    expect(canineBark).toBeGreaterThan(0.8);
    expect(canineBark - steadyHum).toBeGreaterThan(0.32);
    expect(canineBark - windNoise).toBeGreaterThan(0.55);
    expect(canineBark - humanSpeech).toBeGreaterThan(0.35);
    expect(windNoise).toBeLessThan(0.28);
  });

  it('tracks spectral flux onset vs sustained tail cleanly', () => {
    const quiet = new Float32Array(512).fill(0.01);
    const burst = new Float32Array(512).fill(0.42);
    const fluxOnset = computeSpectralFlux(burst, quiet);
    const fluxSteady = computeSpectralFlux(burst, burst);
    const stats = computeSpectralStats(burst, 44100, 1024);

    expect(fluxOnset).toBeGreaterThan(0.8);
    expect(fluxSteady).toBe(0);
    expect(stats.spectralFlatness).toBeGreaterThan(0.8);
  });
});
