import {
  CONQUEROR_CONFIG,
  RANK_TIERS,
  TIER_ORDER,
  getHighestRating,
  getRankInfo,
  getTierById,
  getTierIndex,
  isRankUp,
} from '@config/ranks.js';

export {
  CONQUEROR_CONFIG,
  RANK_TIERS,
  TIER_ORDER,
  getHighestRating,
  getRankInfo,
  getTierById,
  getTierIndex,
  isRankUp,
};

export function getTier(rating, leaderboardRank = null) {
  return getRankInfo(rating, leaderboardRank).tierName;
}

export function getProblemRatingTierColor(rating = 1200) {
  return getRankInfo(Number(rating) || 1200).theme.accentText;
}

export function getTierBadgeClass(tierOrRating) {
  const info =
    typeof tierOrRating === 'number'
      ? getRankInfo(tierOrRating)
      : getRankInfo(
          RANK_TIERS.find((t) => t.name.toLowerCase() === String(tierOrRating || '').toLowerCase())
            ?.minRating ?? 1200
        );

  const map = {
    conqueror: 'border-yellow-300/60 bg-yellow-400/15 text-yellow-200',
    ace: 'border-rose-400/60 bg-rose-500/15 text-rose-300',
    crown: 'border-purple-400/60 bg-purple-500/15 text-purple-300',
    diamond: 'border-sky-400/60 bg-sky-500/15 text-sky-300',
    platinum: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300',
    gold: 'border-amber-400/60 bg-amber-500/15 text-amber-300',
    silver: 'border-slate-300/45 bg-slate-400/15 text-slate-200',
    bronze: 'border-orange-500/45 bg-orange-500/15 text-orange-300',
  };
  return map[info.tierId] || map.gold;
}
