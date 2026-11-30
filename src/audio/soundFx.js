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

  playCountdownTick(step) {
    if (step > 0) {
      this.playTone(520, 0.14, 'square', 0.10, 440);
    } else {
      // Battle start gong!
      this.playTone(220, 0.45, 'sawtooth', 0.18, 110);
      this.playTone(660, 0.25, 'triangle', 0.14, 880);
    }
  }

  playBarkImpact(similarity = 0.7) {
    const base = 180 + similarity * 240;
    this.playTone(base, 0.09, 'sawtooth', 0.09, base * 0.55);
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
