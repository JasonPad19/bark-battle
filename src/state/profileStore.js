import { BREEDS } from '../../shared/breeds.js';

export const PROFILE_STORAGE_KEY = 'bark_battle_alpha_profile_v1';

export const ACHIEVEMENTS = [
  {
    id: 'first_win',
    emoji: '🏆',
    title: 'First Plaza Victory',
    desc: 'Win your first barking battle'
  },
  {
    id: 'purebred_85',
    emoji: '🎯',
    title: 'Purebred Vocalist',
    desc: 'Land a single bark at 85%+ breed similarity'
  },
  {
    id: 'ko_alpha',
    emoji: '💥',
    title: 'K.O. Alpha',
    desc: 'Win a match by pushing the bar to total K.O.'
  },
  {
    id: 'combo_5',
    emoji: '😤',
    title: 'Unstoppable Rage',
    desc: 'Reach a 5x bark rage combo'
  },
  {
    id: 'pack_explorer',
    emoji: '🐾',
    title: 'Pack Explorer',
    desc: 'Battle with at least 3 different dog breeds'
  },
  {
    id: 'fever_clutch',
    emoji: '🔥',
    title: 'Fever Finisher',
    desc: 'Win a duel that reached Fever Time'
  }
];

function createDefaultProfile() {
  return {
    name: 'Doggo 1',
    favoriteBreed: 'pomeranian',
    preferredAccessory: 'none',
    matchesPlayed: 0,
    wins: 0,
    koWins: 0,
    winStreak: 0,
    bestWinStreak: 0,
    bestSimilarity: 0,
    breedsUsed: [],
    maxCombo: 0,
    unlockedAchievements: [],
    onboardingDismissed: false,
    reducedMotion: false
  };
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadProfile(storage = getDefaultStorage()) {
  const base = createDefaultProfile();
  if (!storage) return base;
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      ...parsed,
      breedsUsed: Array.isArray(parsed.breedsUsed) ? parsed.breedsUsed : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements
        : []
    };
  } catch {
    return base;
  }
}

export function saveProfile(profile, storage = getDefaultStorage()) {
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

export function updateProfilePrefs(patch, storage = getDefaultStorage()) {
  const profile = { ...loadProfile(storage), ...patch };
  saveProfile(profile, storage);
  return profile;
}

export function recordMatchOutcome(
  {
    won = false,
    isKo = false,
    breedId = 'pomeranian',
    bestBarkSimilarity = 0,
    maxCombo = 0,
    reachedFever = false
  },
  storage = getDefaultStorage()
) {
  const profile = loadProfile(storage);
  profile.matchesPlayed += 1;

  if (won) {
    profile.wins += 1;
    profile.winStreak += 1;
    profile.bestWinStreak = Math.max(profile.bestWinStreak, profile.winStreak);
    if (isKo) profile.koWins += 1;
  } else {
    profile.winStreak = 0;
  }

  profile.bestSimilarity = Math.max(profile.bestSimilarity, Number(bestBarkSimilarity) || 0);
  profile.maxCombo = Math.max(profile.maxCombo, Number(maxCombo) || 0);

  if (breedId && !profile.breedsUsed.includes(breedId)) {
    profile.breedsUsed.push(breedId);
  }

  const newlyUnlocked = [];
  const unlock = (id) => {
    if (!profile.unlockedAchievements.includes(id)) {
      profile.unlockedAchievements.push(id);
      const meta = ACHIEVEMENTS.find((a) => a.id === id);
      if (meta) newlyUnlocked.push(meta);
    }
  };

  if (won) unlock('first_win');
  if (bestBarkSimilarity >= 85) unlock('purebred_85');
  if (won && isKo) unlock('ko_alpha');
  if (maxCombo >= 5) unlock('combo_5');
  if (profile.breedsUsed.length >= 3) unlock('pack_explorer');
  if (won && reachedFever) unlock('fever_clutch');

  saveProfile(profile, storage);
  return { profile, newlyUnlocked };
}

export function computeMatchSuperlatives(room) {
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const awards = [];

  if (!p1 || !p2) return awards;

  const mostAccurate =
    p1.stats.bestBarkSimilarity >= p2.stats.bestBarkSimilarity ? p1 : p2;
  if (mostAccurate.stats.bestBarkSimilarity > 0) {
    const bName =
      BREEDS[mostAccurate.stats.bestMatchedBreedId]?.name ||
      BREEDS[mostAccurate.breedId]?.name ||
      'Dog';
    awards.push({
      emoji: '🎯',
      title: 'Purebred Peak',
      detail: `${mostAccurate.name} (${mostAccurate.stats.bestBarkSimilarity}% ${bName})`
    });
  }

  const topBarker = p1.stats.barkCount >= p2.stats.barkCount ? p1 : p2;
  if (topBarker.stats.barkCount > 0) {
    awards.push({
      emoji: '⚡',
      title: 'Relentless Barker',
      detail: `${topBarker.name} (${topBarker.stats.barkCount} bursts)`
    });
  }

  const comboKing =
    (p1.stats.maxCombo || 0) >= (p2.stats.maxCombo || 0) ? p1 : p2;
  if ((comboKing.stats.maxCombo || 0) >= 2) {
    awards.push({
      emoji: '😤',
      title: 'Combo Demon',
      detail: `${comboKing.name} (${comboKing.stats.maxCombo}x streak)`
    });
  }

  if (room.everReachedFever && room.winnerSlot !== -1) {
    const w = room.players.find((p) => p.slot === room.winnerSlot);
    if (w) {
      awards.push({
        emoji: '🔥',
        title: 'Fever Survivor',
        detail: `${w.name} thrived in 1.5x Fever Time`
      });
    }
  }

  return awards;
}

export function buildBragCardText(room, youSlot = 0) {
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const winner = room.players.find((p) => p.slot === room.winnerSlot);
  const p1Breed = p1 ? BREEDS[p1.breedId]?.name : 'Dog';
  const p2Breed = p2 ? BREEDS[p2.breedId]?.name : 'Dog';

  const header =
    room.winnerSlot === -1 || !winner
      ? '叫！ BARK BATTLE — DRAW!'
      : `叫！ BARK BATTLE — ${winner.name} (${BREEDS[winner.breedId]?.name}) WINS${room.winReason === 'KO' ? ' BY K.O.!' : '!'}`;

  const p1Line = p1
    ? `${p1.slot === youSlot ? '👉 ' : ''}${p1.name} [${p1Breed}]: ${p1.stats.avgSimilarity}% avg · ${p1.stats.bestBarkSimilarity}% peak (${p1.stats.barkCount} barks)`
    : '';
  const p2Line = p2
    ? `${p2.slot === youSlot ? '👉 ' : ''}${p2.name} [${p2Breed}]: ${p2.stats.avgSimilarity}% avg · ${p2.stats.bestBarkSimilarity}% peak (${p2.stats.barkCount} barks)`
    : '';

  return [header, p1Line, p2Line, `Dominance: ${room.balance}% vs ${Math.round((100 - room.balance) * 10) / 10}%`]
    .filter(Boolean)
    .join('\n');
}
