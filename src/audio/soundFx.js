class SoundFx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.14, type = 'triangle', gainPeak = 0.16, freqEnd = null) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBarkPulse(ctx, startAt, { fStart, fPeak, fEnd, dur, filterHz, q = 3.5, rasp = 0 }) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = rasp > 0.4 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(fStart, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(50, fPeak), startAt + dur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(Math.max(45, fEnd), startAt + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, startAt);
    filter.Q.value = q;

    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.26, startAt + Math.min(0.025, dur * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + dur + 0.03);
  }

  /**
   * Synthesizes a recognizable reference bark cadence & pitch contour for each dog breed.
   */
  playBreedSample(breedId) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;

    switch (breedId) {
      case 'pomeranian':
        for (let i = 0; i < 3; i++) {
          this.playBarkPulse(ctx, t + i * 0.19, {
            fStart: 460,
            fPeak: 660,
            fEnd: 410,
            dur: 0.12,
            filterHz: 1650,
            rasp: 0.2
          });
        }
        break;
      case 'chihuahua':
        for (let i = 0; i < 4; i++) {
          this.playBarkPulse(ctx, t + i * 0.14, {
            fStart: 620,
            fPeak: 880,
            fEnd: 540,
            dur: 0.09,
            filterHz: 2100,
            rasp: 0.2
          });
        }
        break;
      case 'bulldog':
        for (let i = 0; i < 2; i++) {
          this.playBarkPulse(ctx, t + i * 0.34, {
            fStart: 135,
            fPeak: 175,
            fEnd: 105,
            dur: 0.24,
            filterHz: 680,
            q: 2.4,
            rasp: 0.8
          });
        }
        break;
      case 'husky':
        this.playBarkPulse(ctx, t, {
          fStart: 240,
          fPeak: 420,
          fEnd: 290,
          dur: 0.52,
          filterHz: 1050,
          q: 3.0,
          rasp: 0.15
        });
        break;
      case 'beagle':
        for (let i = 0; i < 2; i++) {
          this.playBarkPulse(ctx, t + i * 0.32, {
            fStart: 270,
            fPeak: 385,
            fEnd: 240,
            dur: 0.25,
            filterHz: 1120,
            q: 3.8,
            rasp: 0.25
          });
        }
        break;
      case 'shiba':
      default:
        for (let i = 0; i < 2; i++) {
          this.playBarkPulse(ctx, t + i * 0.24, {
            fStart: 330,
            fPeak: 490,
            fEnd: 300,
            dur: 0.17,
            filterHz: 1320,
            rasp: 0.3
          });
        }
        break;
    }
  }

  playCountdownTick(step) {
    if (step > 0) {
      this.playTone(520, 0.14, 'square', 0.10, 440);
    } else {
      this.playTone(220, 0.45, 'sawtooth', 0.18, 110);
      this.playTone(660, 0.25, 'triangle', 0.14, 880);
    }
  }

  playBarkImpact(similarity = 0.7) {
    const base = 180 + similarity * 240;
    this.playTone(base, 0.09, 'sawtooth', 0.09, base * 0.55);
  }

  playNearKoTick() {
    this.playTone(760, 0.08, 'square', 0.06, 620);
  }

  playVictory(won) {
    if (won) {
      this.playTone(523, 0.16, 'triangle', 0.15);
      setTimeout(() => this.playTone(659, 0.16, 'triangle', 0.15), 110);
      setTimeout(() => this.playTone(784, 0.34, 'triangle', 0.18), 220);
    } else {
      this.playTone(392, 0.2, 'sawtooth', 0.11, 290);
      setTimeout(() => this.playTone(280, 0.35, 'sawtooth', 0.11, 180), 180);
    }
  }
}

export const soundFx = new SoundFx();
