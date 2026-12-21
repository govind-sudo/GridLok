import User from '../models/User.js';
import { getRankInfo } from '../../config/ranks.js';

export function getTier(rating, leaderboardRank = null) {
  return getRankInfo(rating, leaderboardRank).tierName;
}

export function getKFactor(rating, matchesPlayed) {
  if (matchesPlayed < 20) return 40;
  if (rating < 2000) return 24;
  return 16;
}

export function calculateElo({ ratingA, matchesA, ratingB, matchesB, outcomeA }) {
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const expectedB = 1 - expectedA;
  const outcomeB = 1 - outcomeA;

  const kA = getKFactor(ratingA, matchesA);
  const kB = getKFactor(ratingB, matchesB);

  const deltaA = Math.round(kA * (outcomeA - expectedA));
  const deltaB = Math.round(kB * (outcomeB - expectedB));

  const afterA = Math.max(100, ratingA + deltaA);
  const afterB = Math.max(100, ratingB + deltaB);

  return {
    playerA: { ratingBefore: ratingA, ratingAfter: afterA, delta: afterA - ratingA },
    playerB: { ratingBefore: ratingB, ratingAfter: afterB, delta: afterB - ratingB },
  };
}

export async function applyMatchRatings({ userAId, userBId, timeControl, winnerSlot }) {
  const [userA, userB] = await Promise.all([
    User.findById(userAId),
    User.findById(userBId),
  ]);

  if (!userA || !userB) {
    throw new Error('Both users must exist to apply ratings');
  }

  const ratingA = userA.ratings?.[timeControl] ?? 1200;
  const ratingB = userB.ratings?.[timeControl] ?? 1200;
  const matchesA = userA.matchesPlayed ?? (userA.wins + userA.losses + (userA.draws || 0));
  const matchesB = userB.matchesPlayed ?? (userB.wins + userB.losses + (userB.draws || 0));

  const outcomeA = winnerSlot === 0 ? 1 : winnerSlot === 1 ? 0 : 0.5;
  const elo = calculateElo({ ratingA, matchesA, ratingB, matchesB, outcomeA });

  userA.ratings[timeControl] = elo.playerA.ratingAfter;
  userB.ratings[timeControl] = elo.playerB.ratingAfter;
  userA.matchesPlayed = matchesA + 1;
  userB.matchesPlayed = matchesB + 1;

  if (winnerSlot === 0) {
    userA.wins += 1;
    userA.winStreak += 1;
    userB.losses += 1;
    userB.winStreak = 0;
  } else if (winnerSlot === 1) {
    userB.wins += 1;
    userB.winStreak += 1;
    userA.losses += 1;
    userA.winStreak = 0;
  } else {
    userA.draws = (userA.draws || 0) + 1;
    userB.draws = (userB.draws || 0) + 1;
    userA.winStreak = 0;
    userB.winStreak = 0;
  }

  await Promise.all([userA.save(), userB.save()]);

  return elo;
}
