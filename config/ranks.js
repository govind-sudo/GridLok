/**
 * Shared Rank & Tier Configuration for GridLok (Client & Server).
 * Edit thresholds or tier themes here to update both frontend and backend.
 */

export const CONQUEROR_CONFIG = {
  minRating: 2400,
  topCount: 100,
};

export const RANK_TIERS = [
  {
    id: 'bronze',
    name: 'Bronze',
    minRating: 0,
    maxRating: 899,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 0, max: 299 },
      { code: 'II', min: 300, max: 599 },
      { code: 'I', min: 600, max: 899 },
    ],
    theme: {
      primary: '#cd7f32',
      secondary: '#f59e0b',
      accentText: '#fdba74',
      glow: 'rgba(205, 127, 50, 0.36)',
      tint: 'rgba(205, 127, 50, 0.10)',
      border: 'rgba(205, 127, 50, 0.48)',
      gradient: 'linear-gradient(135deg, rgba(120, 53, 15, 0.35), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'silver',
    name: 'Silver',
    minRating: 900,
    maxRating: 1199,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 900, max: 999 },
      { code: 'II', min: 1000, max: 1099 },
      { code: 'I', min: 1100, max: 1199 },
    ],
    theme: {
      primary: '#cbd5e1',
      secondary: '#94a3b8',
      accentText: '#e2e8f0',
      glow: 'rgba(203, 213, 225, 0.34)',
      tint: 'rgba(148, 163, 184, 0.10)',
      border: 'rgba(148, 163, 184, 0.45)',
      gradient: 'linear-gradient(135deg, rgba(71, 85, 105, 0.32), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'gold',
    name: 'Gold',
    minRating: 1200,
    maxRating: 1499,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 1200, max: 1299 },
      { code: 'II', min: 1300, max: 1399 },
      { code: 'I', min: 1400, max: 1499 },
    ],
    theme: {
      primary: '#fbbf24',
      secondary: '#f59e0b',
      accentText: '#fde68a',
      glow: 'rgba(251, 191, 36, 0.40)',
      tint: 'rgba(251, 191, 36, 0.11)',
      border: 'rgba(251, 191, 36, 0.50)',
      gradient: 'linear-gradient(135deg, rgba(161, 98, 7, 0.36), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'platinum',
    name: 'Platinum',
    minRating: 1500,
    maxRating: 1799,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 1500, max: 1599 },
      { code: 'II', min: 1600, max: 1699 },
      { code: 'I', min: 1700, max: 1799 },
    ],
    theme: {
      primary: '#00ff88',
      secondary: '#2dd4bf',
      accentText: '#6ee7b7',
      glow: 'rgba(0, 255, 136, 0.42)',
      tint: 'rgba(0, 255, 136, 0.10)',
      border: 'rgba(0, 255, 136, 0.48)',
      gradient: 'linear-gradient(135deg, rgba(6, 95, 70, 0.38), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'diamond',
    name: 'Diamond',
    minRating: 1800,
    maxRating: 2099,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 1800, max: 1899 },
      { code: 'II', min: 1900, max: 1999 },
      { code: 'I', min: 2000, max: 2099 },
    ],
    theme: {
      primary: '#38bdf8',
      secondary: '#818cf8',
      accentText: '#7dd3fc',
      glow: 'rgba(56, 189, 248, 0.46)',
      tint: 'rgba(56, 189, 248, 0.11)',
      border: 'rgba(56, 189, 248, 0.52)',
      gradient: 'linear-gradient(135deg, rgba(3, 105, 161, 0.42), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'crown',
    name: 'Crown',
    minRating: 2100,
    maxRating: 2399,
    hasDivisions: true,
    divisions: [
      { code: 'III', min: 2100, max: 2199 },
      { code: 'II', min: 2200, max: 2299 },
      { code: 'I', min: 2300, max: 2399 },
    ],
    theme: {
      primary: '#a855f7',
      secondary: '#ec4899',
      accentText: '#d8b4fe',
      glow: 'rgba(168, 85, 247, 0.48)',
      tint: 'rgba(168, 85, 247, 0.12)',
      border: 'rgba(168, 85, 247, 0.55)',
      gradient: 'linear-gradient(135deg, rgba(107, 33, 168, 0.44), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'ace',
    name: 'Ace',
    minRating: 2400,
    maxRating: null,
    hasDivisions: false,
    divisions: [],
    theme: {
      primary: '#f43f5e',
      secondary: '#fb923c',
      accentText: '#fda4af',
      glow: 'rgba(244, 63, 94, 0.52)',
      tint: 'rgba(244, 63, 94, 0.12)',
      border: 'rgba(244, 63, 94, 0.58)',
      gradient: 'linear-gradient(135deg, rgba(159, 18, 57, 0.46), rgba(17, 17, 22, 0.92))',
    },
  },
  {
    id: 'conqueror',
    name: 'Conqueror',
    minRating: CONQUEROR_CONFIG.minRating,
    maxRating: null,
    hasDivisions: false,
    topOnly: CONQUEROR_CONFIG.topCount,
    divisions: [],
    theme: {
      primary: '#fde047',
      secondary: '#ff2a85',
      accentText: '#fef08a',
      glow: 'rgba(253, 224, 71, 0.62)',
      tint: 'rgba(253, 224, 71, 0.13)',
      border: 'rgba(253, 224, 71, 0.68)',
      gradient: 'linear-gradient(135deg, rgba(180, 83, 9, 0.48), rgba(131, 24, 67, 0.35), rgba(17, 17, 22, 0.94))',
    },
  },
];

export const TIER_ORDER = RANK_TIERS.map((t) => t.id);

export function getTierById(tierId) {
  return RANK_TIERS.find((t) => t.id === tierId) || RANK_TIERS[0];
}

export function getTierIndex(tierId) {
  const idx = TIER_ORDER.indexOf(tierId);
  return idx === -1 ? 0 : idx;
}

/**
 * Compute detailed rank/division/progression object from rating and optional leaderboard rank.
 */
export function getRankInfo(rating = 1200, leaderboardRank = null) {
  const safeRating = Math.max(0, Math.round(Number(rating) || 0));

  if (
    leaderboardRank !== null &&
    leaderboardRank !== undefined &&
    leaderboardRank >= 1 &&
    leaderboardRank <= CONQUEROR_CONFIG.topCount &&
    safeRating >= CONQUEROR_CONFIG.minRating
  ) {
    const tier = getTierById('conqueror');
    return {
      tierId: 'conqueror',
      tierName: 'Conqueror',
      tierIndex: getTierIndex('conqueror'),
      division: null,
      divisionIndex: 0,
      leaderboardRank,
      label: `Conqueror #${leaderboardRank}`,
      shortLabel: `CONQ #${leaderboardRank}`,
      rating: safeRating,
      nextLabel: 'Top 1 Apex',
      nextThreshold: null,
      pointsToPromote: 0,
      progressPct: 100,
      hasShinyFx: true,
      theme: tier.theme,
    };
  }

  if (safeRating >= 2400) {
    const tier = getTierById('ace');
    return {
      tierId: 'ace',
      tierName: 'Ace',
      tierIndex: getTierIndex('ace'),
      division: null,
      divisionIndex: 0,
      leaderboardRank: leaderboardRank || null,
      label: 'Ace',
      shortLabel: 'ACE',
      rating: safeRating,
      nextLabel: `Top ${CONQUEROR_CONFIG.topCount} Conqueror`,
      nextThreshold: null,
      pointsToPromote: 0,
      progressPct: 100,
      hasShinyFx: true,
      theme: tier.theme,
    };
  }

  let matchedTier = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (tier.id === 'conqueror' || tier.id === 'ace') continue;
    if (safeRating >= tier.minRating && (tier.maxRating === null || safeRating <= tier.maxRating)) {
      matchedTier = tier;
      break;
    }
  }

  let divIdx = 0;
  let divObj = matchedTier.divisions[0];
  for (let i = 0; i < matchedTier.divisions.length; i += 1) {
    const d = matchedTier.divisions[i];
    if (safeRating >= d.min && safeRating <= d.max) {
      divIdx = i;
      divObj = d;
      break;
    }
  }

  const nextThreshold = divObj.max + 1;
  const span = Math.max(1, nextThreshold - divObj.min);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safeRating - divObj.min) / span) * 100)));
  const pointsToPromote = Math.max(1, nextThreshold - safeRating);

  let nextLabel = '';
  if (divIdx < matchedTier.divisions.length - 1) {
    nextLabel = `${matchedTier.name} ${matchedTier.divisions[divIdx + 1].code}`;
  } else {
    const nextTier = RANK_TIERS[getTierIndex(matchedTier.id) + 1];
    nextLabel = nextTier?.hasDivisions ? `${nextTier.name} ${nextTier.divisions[0].code}` : nextTier?.name || 'Ace';
  }

  return {
    tierId: matchedTier.id,
    tierName: matchedTier.name,
    tierIndex: getTierIndex(matchedTier.id),
    division: divObj.code,
    divisionIndex: divIdx + 1, // 1 = III, 2 = II, 3 = I
    leaderboardRank: null,
    label: `${matchedTier.name} ${divObj.code}`,
    shortLabel: `${matchedTier.name.slice(0, 4).toUpperCase()} ${divObj.code}`,
    rating: safeRating,
    nextLabel,
    nextThreshold,
    pointsToPromote,
    progressPct,
    hasShinyFx: getTierIndex(matchedTier.id) >= getTierIndex('platinum'),
    theme: matchedTier.theme,
  };
}

export function getHighestRating(ratings = {}) {
  return Math.max(
    ratings?.blitz ?? 1200,
    ratings?.rapid ?? 1200,
    ratings?.classic ?? 1200
  );
}

export function isRankUp(beforeRating, afterRating, beforeConqRank = null, afterConqRank = null) {
  const before = getRankInfo(beforeRating, beforeConqRank);
  const after = getRankInfo(afterRating, afterConqRank);
  if (after.tierIndex > before.tierIndex) return 1;
  if (after.tierIndex < before.tierIndex) return -1;
  if (after.divisionIndex > before.divisionIndex) return 1;
  if (after.divisionIndex < before.divisionIndex) return -1;
  return 0;
}
