import { computeBreedSimilarity, identifyBestBreed, BREEDS } from '../../shared/breeds.js';
import { MATCH_MODES } from '../../shared/protocol.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes RMS amplitude and Zero-Crossing Rate from a Float32 time-domain frame.
 */
export function computeTimeDomainStats(samples) {
  let sumSq = 0;
  let zcrCount = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    sumSq += s * s;
    if (i > 0 && ((samples[i - 1] >= 0 && s < 0) || (samples[i - 1] < 0 && s >= 0))) {
      zcrCount++;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, n));
  const zcr = zcrCount / Math.max(1, n - 1);
  return { rms, zcr };
}

/**
 * Estimates fundamental frequency (f0Hz) and harmonic clarity [0..1]
 * using normalized autocorrelation over [70 Hz, 1250 Hz].
 */
export function estimatePitchAndHarmonicity(samples, sampleRate = 44100) {
  const n = samples.length;
  const minLag = Math.max(8, Math.floor(sampleRate / 1250));
  const maxLag = Math.min(Math.floor(n * 0.6), Math.floor(sampleRate / 70));

  if (maxLag <= minLag) {
    return { f0Hz: 0, harmonicity: 0 };
  }

  // Remove DC offset
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;

  const centered = new Float32Array(n);
  let totalEnergy = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i] - mean;
    centered[i] = v;
    totalEnergy += v * v;
  }

  if (totalEnergy < 1e-6) {
    return { f0Hz: 0, harmonicity: 0 };
  }

  let bestLag = 0;
  let bestCorr = -1;
  const corrValues = new Float32Array(maxLag + 2);

  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let normA = 0;
    let normB = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = centered[i];
      const b = centered[i + lag];
      cross += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    const corr = denom > 1e-8 ? cross / denom : 0;
    corrValues[lag] = corr;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  // Prefer the earliest strong harmonic peak (avoids octave-down errors)
  const threshold = Math.max(0.45, bestCorr * 0.86);
  let chosenLag = bestLag;
  for (let lag = minLag + 1; lag < bestLag; lag++) {
    if (
      corrValues[lag] >= threshold &&
      corrValues[lag] >= corrValues[lag - 1] &&
      corrValues[lag] >= corrValues[lag + 1]
    ) {
      chosenLag = lag;
      break;
    }
  }

  // Parabolic refinement around chosenLag
  let refinedLag = chosenLag;
  if (chosenLag > minLag && chosenLag < maxLag) {
    const prev = corrValues[chosenLag - 1];
    const curr = corrValues[chosenLag];
    const next = corrValues[chosenLag + 1];
    const denom = 2 * (2 * curr - prev - next);
    if (Math.abs(denom) > 1e-6) {
      refinedLag += (next - prev) / denom;
    }
  }

  const f0Hz = refinedLag > 0 ? sampleRate / refinedLag : 0;
  const harmonicity = clamp(bestCorr, 0, 1);
  return { f0Hz, harmonicity };
}

/**
 * Computes spectral centroid (Hz), band balance, and spectral flatness
 * from linear magnitude or dB FFT bins.
 */
export function computeSpectralStats(freqMagnitudes, sampleRate = 44100, fftSize = 2048) {
  const binHz = sampleRate / fftSize;
  let weightedSum = 0;
  let magSum = 0;
  let logSum = 0;
  let validBins = 0;
  let lowEnergy = 0;
  let midEnergy = 0;
  let highEnergy = 0;

  for (let i = 1; i < freqMagnitudes.length; i++) {
    const freq = i * binHz;
    if (freq > 6000) break;
    const mag = Math.max(1e-7, freqMagnitudes[i]);
    weightedSum += freq * mag;
    magSum += mag;
    logSum += Math.log(mag);
    validBins++;

    if (freq < 350) lowEnergy += mag;
    else if (freq < 1400) midEnergy += mag;
    else highEnergy += mag;
  }

  const centroidHz = magSum > 1e-6 ? weightedSum / magSum : 0;
  const arithmeticMean = magSum / Math.max(1, validBins);
  const geometricMean = Math.exp(logSum / Math.max(1, validBins));
  const spectralFlatness = arithmeticMean > 1e-7 ? clamp(geometricMean / arithmeticMean, 0, 1) : 1;

  const totalBand = Math.max(1e-6, lowEnergy + midEnergy + highEnergy);
  return {
    centroidHz,
    spectralFlatness,
    lowRatio: lowEnergy / totalBand,
    midRatio: midEnergy / totalBand,
    highRatio: highEnergy / totalBand
  };
}

/**
 * Computes how authentically a sound burst resembles a canine vocalization
 * rather than background hiss, flat drone, or mic bump.
 */
export function computeCanineAuthenticity({
  rms,
  harmonicity,
  centroidHz,
  spectralFlatness,
  zcr,
  durationMs,
  pitchGlide,
  attackSharpness
}) {
  if (rms < 0.015) return 0;

  // Real vocalizations have harmonic periodicity (even raspy growls > 0.28)
  const harmonicScore = clamp((harmonicity - 0.16) / 0.52, 0, 1);

  // Wind/blowing has high spectral flatness & low harmonicity; tonal barks have lower flatness
  const tonalContrast = clamp(1 - spectralFlatness * 1.15, 0, 1);

  // Canine formants sit comfortably in 220 Hz - 3000 Hz
  let bandScore = 0;
  if (centroidHz >= 220 && centroidHz <= 3200) {
    bandScore = 1;
  } else if (centroidHz > 100 && centroidHz < 4200) {
    bandScore = 0.55;
  }

  // Bark envelope: snappy attack + 60..650 ms duration (penalizes 2s monotone drones)
  const attackScore = clamp(attackSharpness * 1.2, 0.2, 1);
  let envScore = 0.7;
  if (durationMs >= 55 && durationMs <= 550) {
    envScore = 1.0;
  } else if (durationMs > 550 && durationMs <= 950) {
    envScore = 0.72;
  } else if (durationMs > 950) {
    envScore = clamp(1 - (durationMs - 950) / 1400, 0.25, 0.72);
  }

  // Pitch dynamics: barks bend in pitch rather than holding a flat robotic sine wave
  const glideScore = clamp(0.38 + pitchGlide * 0.9, 0.35, 1);

  // Guard against ultra-high static/hiss
  const zcrPenalty = zcr > 0.32 ? 0.6 : 1.0;

  const raw =
    (harmonicScore * 0.36 +
      tonalContrast * 0.16 +
      bandScore * 0.16 +
      attackScore * 0.14 +
      envScore * 0.10 +
      glideScore * 0.08) *
    zcrPenalty;

  return clamp(raw, 0, 1);
}

/**
 * Stateful real-time microphone analyzer + burst tracker for Bark Battle.
 */
export class BarkAnalyzer {
  constructor() {
    this.audioCtx = null;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.timeBuf = null;
    this.freqByteBuf = null;
    this.freqMagBuf = null;

    this.noiseFloorRms = 0.014;
    this.isCalibrating = false;
    this.prevRms = 0;
    this.inBurst = false;
    this.burstStartMs = 0;
    this.burstPeakRms = 0;
    this.burstF0Samples = [];
    this.burstCentroidSamples = [];
    this.burstRoughnessSamples = [];
    this.burstAttackMax = 0;
    this.recentBurstTimes = [];
    this.lastBurstEmittedMs = 0;

    this.targetBreedId = 'pomeranian';
    this.mode = MATCH_MODES.BREED_TARGET;
  }

  setTarget(breedId, mode = MATCH_MODES.BREED_TARGET) {
    if (BREEDS[breedId]) this.targetBreedId = breedId;
    this.mode = mode;
  }

  async enableMicrophone() {
    if (this.stream && this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      return this.stream;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.stream = stream;
    this.source = this.audioCtx.createMediaStreamSource(stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.25;

    this.source.connect(this.analyser);
    this.timeBuf = new Float32Array(this.analyser.fftSize);
    this.freqByteBuf = new Uint8Array(this.analyser.frequencyBinCount);
    this.freqMagBuf = new Float32Array(this.analyser.frequencyBinCount);

    await this.calibrateNoiseFloor(650);
    return stream;
  }

  async calibrateNoiseFloor(durationMs = 650) {
    if (!this.analyser || !this.timeBuf) return this.noiseFloorRms;
    this.isCalibrating = true;
    const samples = [];
    const started = performance.now();

    while (performance.now() - started < durationMs) {
      this.analyser.getFloatTimeDomainData(this.timeBuf);
      const { rms } = computeTimeDomainStats(this.timeBuf);
      samples.push(rms);
      await new Promise((r) => setTimeout(r, 40));
    }

    if (samples.length > 0) {
      samples.sort((a, b) => a - b);
      const median = samples[Math.floor(samples.length * 0.5)];
      this.noiseFloorRms = clamp(median * 1.45, 0.008, 0.07);
    }
    this.isCalibrating = false;
    return this.noiseFloorRms;
  }

  sampleFrame(nowMs = performance.now()) {
    if (!this.analyser || !this.timeBuf) {
      return null;
    }
    this.analyser.getFloatTimeDomainData(this.timeBuf);
    this.analyser.getByteFrequencyData(this.freqByteBuf);
    for (let i = 0; i < this.freqByteBuf.length; i++) {
      this.freqMagBuf[i] = this.freqByteBuf[i] / 255;
    }

    return this.analyzeBuffers(
      this.timeBuf,
      this.freqMagBuf,
      this.audioCtx.sampleRate,
      this.analyser.fftSize,
      nowMs
    );
  }

  analyzeBuffers(timeSamples, freqMagnitudes, sampleRate = 44100, fftSize = 2048, nowMs = Date.now()) {
    const { rms, zcr } = computeTimeDomainStats(timeSamples);
    const { f0Hz, harmonicity } = estimatePitchAndHarmonicity(timeSamples, sampleRate);
    const spectral = computeSpectralStats(freqMagnitudes, sampleRate, fftSize);

    const activeThreshold = Math.max(0.022, this.noiseFloorRms * 1.85);
    const releaseThreshold = activeThreshold * 0.65;

    const normalizedVol = clamp((rms - this.noiseFloorRms) / 0.24, 0, 1);
    const attackDelta = Math.max(0, rms - this.prevRms);
    const attackSharpness = clamp(attackDelta / Math.max(0.02, activeThreshold), 0, 1);
    this.prevRms = rms * 0.7 + this.prevRms * 0.3;

    // Roughness combines spectral flatness and high/mid grit
    const roughness = clamp(
      (1 - harmonicity) * 0.55 + spectral.spectralFlatness * 0.25 + zcr * 0.9,
      0,
      1
    );

    // Burst state machine
    let isBarkBurst = false;
    if (!this.inBurst && rms >= activeThreshold) {
      this.inBurst = true;
      this.burstStartMs = nowMs;
      this.burstPeakRms = rms;
      this.burstF0Samples = f0Hz > 50 ? [f0Hz] : [];
      this.burstCentroidSamples = [spectral.centroidHz];
      this.burstRoughnessSamples = [roughness];
      this.burstAttackMax = attackSharpness;
    } else if (this.inBurst) {
      this.burstPeakRms = Math.max(this.burstPeakRms, rms);
      this.burstAttackMax = Math.max(this.burstAttackMax, attackSharpness);
      if (f0Hz > 50) this.burstF0Samples.push(f0Hz);
      this.burstCentroidSamples.push(spectral.centroidHz);
      this.burstRoughnessSamples.push(roughness);

      const elapsed = nowMs - this.burstStartMs;
      // Trigger a burst event either when vocal drops below release OR at peak crisp window
      if (rms < releaseThreshold || (elapsed >= 135 && nowMs - this.lastBurstEmittedMs >= 210 && attackSharpness > 0.45)) {
        if (elapsed >= 55) {
          isBarkBurst = true;
          this.lastBurstEmittedMs = nowMs;
          this.recentBurstTimes.push(nowMs);
        }
        if (rms < releaseThreshold) {
          this.inBurst = false;
        } else {
          // Reset window for rapid multi-yips
          this.burstStartMs = nowMs;
          this.burstF0Samples = f0Hz > 50 ? [f0Hz] : [];
        }
      }
    }

    // Prune cadence window (last 2.5s)
    this.recentBurstTimes = this.recentBurstTimes.filter((t) => nowMs - t <= 2500);
    const cadenceHz = this.recentBurstTimes.length / 2.5;

    const currentDurationMs = this.inBurst ? Math.max(80, nowMs - this.burstStartMs) : 160;
    const f0List = this.burstF0Samples.length > 0 ? this.burstF0Samples : (f0Hz > 50 ? [f0Hz] : []);
    let pitchGlide = 0.25;
    if (f0List.length >= 2) {
      const minF = Math.min(...f0List);
      const maxF = Math.max(...f0List);
      pitchGlide = clamp((maxF - minF) / Math.max(80, minF), 0, 1);
    }

    const avgF0 = f0List.length > 0
      ? f0List.reduce((a, b) => a + b, 0) / f0List.length
      : f0Hz;
    const avgCentroid = this.burstCentroidSamples.length > 0
      ? this.burstCentroidSamples.reduce((a, b) => a + b, 0) / this.burstCentroidSamples.length
      : spectral.centroidHz;
    const avgRoughness = this.burstRoughnessSamples.length > 0
      ? this.burstRoughnessSamples.reduce((a, b) => a + b, 0) / this.burstRoughnessSamples.length
      : roughness;

    const features = {
      f0Hz: avgF0,
      centroidHz: avgCentroid,
      durationMs: currentDurationMs,
      roughness: avgRoughness,
      cadenceHz: Math.max(cadenceHz, 1.5),
      pitchGlide
    };

    const authenticity = normalizedVol > 0.04
      ? computeCanineAuthenticity({
          rms,
          harmonicity,
          centroidHz: avgCentroid,
          spectralFlatness: spectral.spectralFlatness,
          zcr,
          durationMs: currentDurationMs,
          pitchGlide,
          attackSharpness: this.burstAttackMax
        })
      : 0;

    const match = this.mode === MATCH_MODES.FREESTYLE
      ? identifyBestBreed(features)
      : computeBreedSimilarity(features, this.targetBreedId);

    const bestMatch = identifyBestBreed(features);
    const hint = this.buildCoachingHint({
      normalizedVol,
      authenticity,
      harmonicity,
      features,
      match,
      bestMatch
    });

    return {
      volume: normalizedVol,
      jawOpen: clamp(normalizedVol * 1.25, 0, 1),
      f0Hz: Math.round(avgF0),
      centroidHz: Math.round(avgCentroid),
      harmonicity,
      authenticity,
      breedSimilarity: match.similarity,
      matchedBreedId: match.breedId,
      detectedBreedId: bestMatch.breedId,
      breakdown: match.breakdown,
      isBarkBurst,
      hint
    };
  }

  buildCoachingHint({ normalizedVol, authenticity, harmonicity, features, match, bestMatch }) {
    if (normalizedVol < 0.06) return 'Bark into your mic!';
    if (harmonicity < 0.22) return 'Too airy/noisy — vocalize your bark!';
    if (features.durationMs > 900) return 'Too steady — bark in sharp bursts!';
    if (authenticity < 0.35) return 'Snap faster like a real bark!';

    if (this.mode === MATCH_MODES.FREESTYLE) {
      const b = BREEDS[bestMatch.breedId];
      if (match.similarity >= 0.78) return `Pure ${b.name} bark!`;
      return `Sounds like ${b.name} (${Math.round(match.similarity * 100)}%)`;
    }

    const target = BREEDS[this.targetBreedId];
    if (match.similarity >= 0.80) return `Spot-on ${target.name}!`;
    if (features.f0Hz > 0 && features.f0Hz < target.acousticProfile.f0Target - target.acousticProfile.f0Tolerance * 0.7) {
      return `Higher pitch for ${target.name}!`;
    }
    if (features.f0Hz > target.acousticProfile.f0Target + target.acousticProfile.f0Tolerance * 0.7) {
      return `Deeper woof for ${target.name}!`;
    }
    return `Keep snapping like a ${target.name}!`;
  }

  destroy() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
    }
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
  }
}
