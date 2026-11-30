import { describe, expect, it } from 'vitest';
import {
  BarkAnalyzer,
  computeCanineAuthenticity,
  estimatePitchAndHarmonicity
} from '../src/audio/barkAnalyzer.js';
import { computeBreedSimilarity, identifyBestBreed } from '../shared/breeds.js';

function synthesizeWaveform(f0Hz, durationSec = 0.046, sampleRate = 44100, { noiseMix = 0, harmonics = 3 } = {}) {
  const len = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let val = 0;
    for (let h = 1; h <= harmonics; h++) {
      val += (1 / h) * Math.sin(2 * Math.PI * f0Hz * h * t);
    }
    val *= 0.25;
    if (noiseMix > 0) {
      val += (Math.random() * 2 - 1) * noiseMix;
    }
    samples[i] = val;
  }
  return samples;
}

function synthesizeSpectrum(centroidHz, fftSize = 2048, sampleRate = 44100, flat = false) {
  const bins = fftSize / 2;
  const mag = new Float32Array(bins);
  const binHz = sampleRate / fftSize;
  for (let i = 1; i < bins; i++) {
    const freq = i * binHz;
    if (flat) {
      mag[i] = 0.35;
    } else {
      const dist = (freq - centroidHz) / (centroidHz * 0.45);
      mag[i] = Math.exp(-0.5 * dist * dist);
    }
  }
  return mag;
}

describe('BarkAnalyzer & Dog Breed Similarity', () => {
  it('estimates pitch accurately for canine bark frequencies', () => {
    const shibaWave = synthesizeWaveform(380);
    const { f0Hz, harmonicity } = estimatePitchAndHarmonicity(shibaWave, 44100);
    expect(f0Hz).toBeGreaterThan(360);
    expect(f0Hz).toBeLessThan(405);
    expect(harmonicity).toBeGreaterThan(0.8);
  });

  it('penalizes pure unvoiced noise vs harmonic vocalized barks', () => {
    const noisyAuth = computeCanineAuthenticity({
      rms: 0.2,
      harmonicity: 0.1,
      centroidHz: 4500,
      spectralFlatness: 0.92,
      zcr: 0.4,
      durationMs: 180,
      pitchGlide: 0.1,
      attackSharpness: 0.4
    });
    const barkAuth = computeCanineAuthenticity({
      rms: 0.22,
      harmonicity: 0.78,
      centroidHz: 1320,
      spectralFlatness: 0.18,
      zcr: 0.08,
      durationMs: 170,
      pitchGlide: 0.45,
      attackSharpness: 0.9
    });
    expect(barkAuth).toBeGreaterThan(0.75);
    expect(noisyAuth).toBeLessThan(0.3);
  });

  it('distinguishes Bulldog deep woofs from Chihuahua high yaps', () => {
    const bulldogFeatures = {
      f0Hz: 145,
      centroidHz: 680,
      durationMs: 240,
      roughness: 0.62,
      cadenceHz: 1.6,
      pitchGlide: 0.22
    };
    const chihuahuaFeatures = {
      f0Hz: 710,
      centroidHz: 2150,
      durationMs: 95,
      roughness: 0.24,
      cadenceHz: 4.5,
      pitchGlide: 0.42
    };

    expect(identifyBestBreed(bulldogFeatures).breedId).toBe('bulldog');
    expect(identifyBestBreed(chihuahuaFeatures).breedId).toBe('chihuahua');

    const bulldogAsChi = computeBreedSimilarity(bulldogFeatures, 'chihuahua').similarity;
    const bulldogAsBull = computeBreedSimilarity(bulldogFeatures, 'bulldog').similarity;
    expect(bulldogAsBull).toBeGreaterThan(bulldogAsChi + 0.35);
  });

  it('detects a bark burst from BarkAnalyzer buffer transitions', () => {
    const analyzer = new BarkAnalyzer();
    analyzer.setTarget('pomeranian');
    const quiet = new Float32Array(2048);
    const flatSpec = new Float32Array(1024);

    // Silence baseline
    analyzer.analyzeBuffers(quiet, flatSpec, 44100, 2048, 1000);

    // Bark onset + sustain + release
    const pomWave = synthesizeWaveform(540);
    const pomSpec = synthesizeSpectrum(1750);
    analyzer.analyzeBuffers(pomWave, pomSpec, 44100, 2048, 1050);
    const release = analyzer.analyzeBuffers(quiet, flatSpec, 44100, 2048, 1180);

    expect(release.isBarkBurst).toBe(true);
    expect(release.breedSimilarity).toBeGreaterThan(0.7);
  });
});
