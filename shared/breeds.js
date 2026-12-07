export const BREEDS = {
  pomeranian: {
    id: 'pomeranian',
    name: 'Pomeranian',
    jpName: 'ポメ',
    cnName: '博美',
    tagline: 'Fluffy rapid-fire yips!',
    barkHint: 'Short, bright, high-pitched "Yip! Yip! Yip!"',
    colors: {
      primary: '#d89b48',
      secondary: '#f6e1be',
      mane: '#e7b467',
      earInner: '#d88a7e',
      muzzle: '#f9ecd6',
      nose: '#251a15',
      eye: '#1c1410'
    },
    proportions: {
      scale: 0.96,
      bodyLen: 1.0,
      bodyRadius: 0.44,
      headRadius: 0.40,
      snoutLen: 0.28,
      earHeight: 0.30,
      earFloppy: false,
      hasMane: true,
      tailStyle: 'plume',
      underbite: false
    },
    acousticProfile: {
      f0Target: 540,
      f0Tolerance: 220,
      centroidTarget: 1750,
      centroidTolerance: 750,
      durationTarget: 135,
      durationTolerance: 95,
      roughnessTarget: 0.26,
      roughnessTolerance: 0.25,
      cadenceTarget: 3.4,
      cadenceTolerance: 1.8,
      glideTarget: 0.35,
      glideTolerance: 0.30
    }
  },
  shiba: {
    id: 'shiba',
    name: 'Shiba Inu',
    jpName: '柴犬',
    cnName: '柴犬',
    tagline: 'Crisp, dramatic street-brawler barks!',
    barkHint: 'Punchy mid-high "Wan! Wan!" with expressive upward snap',
    colors: {
      primary: '#cf8343',
      secondary: '#f8eedf',
      mane: '#d99153',
      earInner: '#d48d7e',
      muzzle: '#fbf4e9',
      nose: '#1e1612',
      eye: '#1c1410'
    },
    proportions: {
      scale: 0.98,
      bodyLen: 1.08,
      bodyRadius: 0.39,
      headRadius: 0.38,
      snoutLen: 0.34,
      earHeight: 0.34,
      earFloppy: false,
      hasMane: false,
      tailStyle: 'curl',
      underbite: false
    },
    acousticProfile: {
      f0Target: 380,
      f0Tolerance: 165,
      centroidTarget: 1320,
      centroidTolerance: 600,
      durationTarget: 185,
      durationTolerance: 110,
      roughnessTarget: 0.32,
      roughnessTolerance: 0.26,
      cadenceTarget: 2.5,
      cadenceTolerance: 1.4,
      glideTarget: 0.48,
      glideTolerance: 0.30
    }
  },
  husky: {
    id: 'husky',
    name: 'Siberian Husky',
    jpName: 'ハスキー',
    cnName: '哈士奇',
    tagline: 'Dramatic vocal howl-barks!',
    barkHint: 'Sustained pitch-sweeping "Rooo-wooo!" or "Awooo!"',
    colors: {
      primary: '#6f7885',
      secondary: '#f2f4f7',
      mane: '#828b99',
      earInner: '#c88c8c',
      muzzle: '#f5f7fa',
      nose: '#1a181c',
      eye: '#4ec4f5'
    },
    proportions: {
      scale: 1.12,
      bodyLen: 1.24,
      bodyRadius: 0.42,
      headRadius: 0.40,
      snoutLen: 0.42,
      earHeight: 0.38,
      earFloppy: false,
      hasMane: true,
      tailStyle: 'bushy',
      underbite: false
    },
    acousticProfile: {
      f0Target: 310,
      f0Tolerance: 155,
      centroidTarget: 1080,
      centroidTolerance: 520,
      durationTarget: 370,
      durationTolerance: 190,
      roughnessTarget: 0.20,
      roughnessTolerance: 0.22,
      cadenceTarget: 1.4,
      cadenceTolerance: 0.9,
      glideTarget: 0.72,
      glideTolerance: 0.28
    }
  },
  bulldog: {
    id: 'bulldog',
    name: 'Bulldog',
    jpName: 'ブルドッグ',
    cnName: '斗牛犬',
    tagline: 'Heavy bass woofs & gravelly growls!',
    barkHint: 'Deep chesty "WOOOOF!" with raspy throat growl',
    colors: {
      primary: '#b67a50',
      secondary: '#f1e4d6',
      mane: '#9c633e',
      earInner: '#c4837a',
      muzzle: '#e8d7c6',
      nose: '#1d1512',
      eye: '#1c1410'
    },
    proportions: {
      scale: 1.06,
      bodyLen: 1.02,
      bodyRadius: 0.50,
      headRadius: 0.46,
      snoutLen: 0.20,
      earHeight: 0.20,
      earFloppy: true,
      hasMane: false,
      tailStyle: 'stub',
      underbite: true
    },
    acousticProfile: {
      f0Target: 145,
      f0Tolerance: 80,
      centroidTarget: 680,
      centroidTolerance: 360,
      durationTarget: 245,
      durationTolerance: 130,
      roughnessTarget: 0.64,
      roughnessTolerance: 0.28,
      cadenceTarget: 1.6,
      cadenceTolerance: 1.0,
      glideTarget: 0.22,
      glideTolerance: 0.25
    }
  },
  chihuahua: {
    id: 'chihuahua',
    name: 'Chihuahua',
    jpName: 'チワワ',
    cnName: '吉娃娃',
    tagline: 'Tiny fury, piercing sonic yaps!',
    barkHint: 'Ultra-high rapid-fire "Yip-yip-yip-yip!"',
    colors: {
      primary: '#e0b379',
      secondary: '#faeedb',
      mane: '#e0b379',
      earInner: '#e09a96',
      muzzle: '#fcf3e6',
      nose: '#2c1e18',
      eye: '#18100c'
    },
    proportions: {
      scale: 0.78,
      bodyLen: 0.90,
      bodyRadius: 0.33,
      headRadius: 0.40,
      snoutLen: 0.24,
      earHeight: 0.46,
      earFloppy: false,
      hasMane: false,
      tailStyle: 'curl',
      underbite: false
    },
    acousticProfile: {
      f0Target: 710,
      f0Tolerance: 260,
      centroidTarget: 2150,
      centroidTolerance: 850,
      durationTarget: 95,
      durationTolerance: 65,
      roughnessTarget: 0.24,
      roughnessTolerance: 0.24,
      cadenceTarget: 4.5,
      cadenceTolerance: 2.0,
      glideTarget: 0.42,
      glideTolerance: 0.30
    }
  },
  beagle: {
    id: 'beagle',
    name: 'Beagle',
    jpName: 'ビーグル',
    cnName: '比格犬',
    tagline: 'Resonant double-baying hunter!',
    barkHint: 'Clear ringing "Barooo! Barooo!" rhythmic bay',
    colors: {
      primary: '#b46f3c',
      secondary: '#f6efe4',
      mane: '#332b29',
      earInner: '#c8877f',
      muzzle: '#fbf4ea',
      nose: '#1d1614',
      eye: '#261a14'
    },
    proportions: {
      scale: 1.0,
      bodyLen: 1.12,
      bodyRadius: 0.40,
      headRadius: 0.38,
      snoutLen: 0.36,
      earHeight: 0.42,
      earFloppy: true,
      hasMane: false,
      tailStyle: 'upright',
      underbite: false
    },
    acousticProfile: {
      f0Target: 320,
      f0Tolerance: 135,
      centroidTarget: 1120,
      centroidTolerance: 480,
      durationTarget: 275,
      durationTolerance: 135,
      roughnessTarget: 0.28,
      roughnessTolerance: 0.24,
      cadenceTarget: 2.1,
      cadenceTolerance: 1.1,
      glideTarget: 0.52,
      glideTolerance: 0.28
    }
  }
};

export const BREED_LIST = Object.values(BREEDS);

function gaussianFit(value, target, tolerance) {
  if (!Number.isFinite(value) || tolerance <= 0) return 0;
  const diff = (value - target) / tolerance;
  return Math.exp(-0.5 * diff * diff);
}

/**
 * Computes how well an observed acoustic bark feature vector fits a dog breed.
 * Returns normalized similarity [0..1] plus per-dimension breakdown.
 */
export function computeBreedSimilarity(features, breedId) {
  const breed = BREEDS[breedId] || BREEDS.shiba;
  const p = breed.acousticProfile;

  const pitchFit = features.f0Hz > 50
    ? gaussianFit(features.f0Hz, p.f0Target, p.f0Tolerance)
    : 0.15;
  const toneFit = gaussianFit(features.centroidHz, p.centroidTarget, p.centroidTolerance);
  const durationFit = features.durationMs > 0
    ? gaussianFit(features.durationMs, p.durationTarget, p.durationTolerance)
    : 0.6;
  const roughnessFit = gaussianFit(features.roughness, p.roughnessTarget, p.roughnessTolerance);
  const cadenceFit = features.cadenceHz > 0
    ? gaussianFit(features.cadenceHz, p.cadenceTarget, p.cadenceTolerance)
    : 0.65;
  const glideFit = gaussianFit(features.pitchGlide, p.glideTarget, p.glideTolerance);

  const weighted =
    pitchFit * 0.32 +
    toneFit * 0.22 +
    durationFit * 0.16 +
    roughnessFit * 0.13 +
    cadenceFit * 0.09 +
    glideFit * 0.08;

  return {
    breedId: breed.id,
    similarity: Math.max(0, Math.min(1, weighted)),
    breakdown: {
      pitchFit,
      toneFit,
      durationFit,
      roughnessFit,
      cadenceFit,
      glideFit
    }
  };
}

/**
 * Finds the best-matching dog breed for a given acoustic feature vector.
 */
export function identifyBestBreed(features) {
  let best = null;
  for (const breed of BREED_LIST) {
    const result = computeBreedSimilarity(features, breed.id);
    if (!best || result.similarity > best.similarity) {
      best = result;
    }
  }
  return best;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/**
 * Pure-JS canine bark authenticity scorer shared between client DSP and server verification.
 */
export function computeCanineAuthenticity({
  rms,
  harmonicity,
  centroidHz,
  spectralFlatness,
  zcr,
  durationMs,
  pitchGlide,
  attackSharpness,
  spectralFlux = 0.35,
  mlAdjustment = null
}) {
  if (rms < 0.015) return 0;

  const harmonicScore = clamp01((harmonicity - 0.18) / 0.54);
  const tonalContrast = clamp01(1 - spectralFlatness * 1.2);

  let bandScore = 0;
  if (centroidHz >= 210 && centroidHz <= 3200) {
    bandScore = 1;
  } else if (centroidHz > 100 && centroidHz < 4200) {
    bandScore = 0.52;
  }

  const burstPunch = Math.max(0.1, clamp01(attackSharpness * 0.65 + spectralFlux * 0.75));

  let envScore = 0.65;
  if (durationMs >= 55 && durationMs <= 520) {
    envScore = 1.0;
  } else if (durationMs > 520 && durationMs <= 900) {
    envScore = 0.7;
  } else if (durationMs > 900) {
    envScore = Math.max(0.18, Math.min(0.7, 1 - (durationMs - 900) / 1200));
  }

  const glideScore = Math.max(0.25, clamp01(0.32 + pitchGlide * 0.95));
  const zcrPenalty = zcr > 0.32 ? 0.55 : 1.0;

  let raw =
    (harmonicScore * 0.33 +
      tonalContrast * 0.14 +
      bandScore * 0.14 +
      burstPunch * 0.19 +
      envScore * 0.11 +
      glideScore * 0.09) *
    zcrPenalty;

  if (mlAdjustment) {
    const { dogScore = 0, speechScore = 0 } = mlAdjustment;
    if (dogScore >= 0.14) {
      raw = raw * 0.68 + clamp01(0.65 + dogScore * 0.8) * 0.32;
    } else if (speechScore > 0.45 && dogScore < 0.06) {
      raw *= 0.62;
    }
  }

  return clamp01(raw);
}

