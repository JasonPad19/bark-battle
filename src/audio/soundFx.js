const AUDIO_PREFS_KEY = 'bark_battle_audio_prefs';

function loadAudioPrefs() {
  try {
    if (typeof localStorage === 'undefined') return {};
    return JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveAudioPrefs(prefs) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const LOBBY_MELODY = [523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 659.25];
const BATTLE_MELODY = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33];
const BASS_NOTES = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 196.0, 164.81];

function slotToPan(slot) {
  if (slot === 0) return -0.55;
  if (slot === 1) return 0.55;
  return 0;
}

class SoundFx {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    const saved = loadAudioPrefs();
    this.masterVolume = typeof saved.masterVolume === 'number' ? saved.masterVolume : 0.75;
    this.sfxEnabled = saved.sfxEnabled !== undefined ? Boolean(saved.sfxEnabled) : true;
    this.bgmEnabled = saved.bgmEnabled !== undefined ? Boolean(saved.bgmEnabled) : true;
    this.muted = false;

    this.bgmMode = 'stopped';
    this.bgmTimer = null;
    this.bgmStep = 0;
  }

  persistPrefs() {
    saveAudioPrefs({
      masterVolume: this.masterVolume,
      sfxEnabled: this.sfxEnabled,
      bgmEnabled: this.bgmEnabled
    });
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && !this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getOutputNode(pan = 0) {
    this.ensureContext();
    const dest = this.masterGain || this.ctx?.destination;
    if (!this.ctx || !dest || pan === 0 || typeof this.ctx.createStereoPanner !== 'function') {
      return dest;
    }
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(dest);
    return panner;
  }

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.02
      );
    }
    this.persistPrefs();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    this.persistPrefs();
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    this.persistPrefs();
    if (!this.bgmEnabled) {
      this.stopBgmTimerOnly();
    } else if (this.bgmMode !== 'stopped') {
      this.startBgm(this.bgmMode);
    }
  }

  startBgm(mode = 'lobby') {
    this.bgmMode = mode;
    if (!this.bgmEnabled || this.muted) return;
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stopBgmTimerOnly();
    const stepMs = mode === 'fever' ? 192 : mode === 'battle' ? 235 : 310;

    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || this.muted || this.bgmMode === 'stopped') return;
      if (this.ctx.state !== 'running') return;
      this.scheduleBgmStep();
    }, stepMs);
  }

  setBgmMode(mode) {
    if (this.bgmMode === mode && this.bgmTimer) return;
    if (mode === 'stopped') {
      this.stopBgm();
    } else {
      this.startBgm(mode);
    }
  }

  stopBgmTimerOnly() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  stopBgm() {
    this.bgmMode = 'stopped';
    this.stopBgmTimerOnly();
  }

  scheduleBgmStep() {
    const ctx = this.ctx;
    const out = this.getOutputNode(0);
    if (!ctx || !out) return;

    const idx = this.bgmStep % 8;
    this.bgmStep++;

    const now = ctx.currentTime;
    const pitchShift = this.bgmMode === 'fever' ? 1.122 : 1.0;
    const melody = this.bgmMode === 'lobby' ? LOBBY_MELODY : BATTLE_MELODY;
    const leadFreq = melody[idx] * pitchShift;
    const bassFreq = BASS_NOTES[idx] * pitchShift;

    if (idx % 2 === 0 || this.bgmMode !== 'lobby') {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreq, now);
      const bPeak = this.bgmMode === 'lobby' ? 0.045 : 0.065;
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.exponentialRampToValueAtTime(bPeak, now + 0.015);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      bassOsc.connect(bassGain);
      bassGain.connect(out);
      bassOsc.start(now);
      bassOsc.stop(now + 0.21);
    }

    if (leadFreq > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = this.bgmMode === 'fever' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(leadFreq, now);
      const peak = this.bgmMode === 'fever' ? 0.032 : 0.045;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  playTone(freq, duration = 0.14, type = 'triangle', gainPeak = 0.16, freqEnd = null, pan = 0) {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const out = this.getOutputNode(pan);
    if (!ctx || !out) return;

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
    gain.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBarkPulse(ctx, startAt, { fStart, fPeak, fEnd, dur, filterHz, q = 3.5, rasp = 0, pan = 0 }) {
    const out = this.getOutputNode(pan);
    if (!out) return;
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
    gain.connect(out);

    osc.start(startAt);
    osc.stop(startAt + dur + 0.03);
  }

  playBreedSample(breedId, slot = null) {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    const pan = slotToPan(slot);

    switch (breedId) {
      case 'pomeranian':
        for (let i = 0; i < 3; i++) {
          this.playBarkPulse(ctx, t + i * 0.19, {
            fStart: 460,
            fPeak: 660,
            fEnd: 410,
            dur: 0.12,
            filterHz: 1650,
            rasp: 0.2,
            pan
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
            rasp: 0.2,
            pan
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
            rasp: 0.8,
            pan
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
          rasp: 0.15,
          pan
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
            rasp: 0.25,
            pan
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
            rasp: 0.3,
            pan
          });
        }
        break;
    }
  }

  playPcmClip(samples, sampleRate = 44100) {
    if (!samples || !samples.length) return false;
    const ctx = this.ensureContext();
    const out = this.getOutputNode(0);
    if (!ctx || !out) return false;

    // Normalize peak gently for clear playback
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    const scale = peak > 0.02 ? Math.min(3.5, 0.75 / peak) : 1;

    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      channel[i] = Math.max(-1, Math.min(1, samples[i] * scale));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(out);
    src.start();
    return true;
  }

  playClick() {
    this.playTone(540, 0.05, 'triangle', 0.07, 680);
  }

  playEmote(emoteId, slot = null) {
    const pan = slotToPan(slot);
    if (emoteId === 'noway') {
      this.playTone(340, 0.18, 'sawtooth', 0.11, 680, pan);
    } else if (emoteId === 'alpha' || emoteId === 'crown') {
      this.playTone(520, 0.1, 'triangle', 0.12, 780, pan);
      setTimeout(() => this.playTone(780, 0.14, 'triangle', 0.12, null, pan), 80);
    } else {
      this.playTone(620, 0.09, 'sine', 0.11, 820, pan);
    }
  }

  playCheerPop() {
    this.playTone(720, 0.07, 'sine', 0.08, 960);
  }

  playFeverHorn() {
    this.playTone(392, 0.14, 'sawtooth', 0.15, 440);
    setTimeout(() => this.playTone(523, 0.18, 'sawtooth', 0.16, 659), 110);
    setTimeout(() => this.playTone(784, 0.32, 'triangle', 0.18), 230);
  }

  playCountdownTick(step) {
    if (step > 0) {
      this.playTone(520, 0.14, 'square', 0.10, 440);
    } else {
      this.playTone(220, 0.45, 'sawtooth', 0.18, 110);
      this.playTone(660, 0.25, 'triangle', 0.14, 880);
    }
  }

  playBarkImpact(similarity = 0.7, slot = null) {
    const base = 180 + similarity * 240;
    this.playTone(base, 0.09, 'sawtooth', 0.09, base * 0.55, slotToPan(slot));
  }

  playNearKoTick() {
    this.playTone(760, 0.08, 'square', 0.07, 620);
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
