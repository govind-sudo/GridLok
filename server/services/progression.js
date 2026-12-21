import User from '../models/User.js';
import {
  CURRENT_SEASON,
  DAILY_MISSION_POOL,
  getClassForTopics,
} from '../../config/progression.js';
import { getHighestRating } from '../../config/ranks.js';

function getUtcDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function pickDailyMissions(dateStr) {
  let seed = 0;
  for (let i = 0; i < dateStr.length; i += 1) {
    seed = (seed * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const pool = [...DAILY_MISSION_POOL];
  const chosen = [];
  for (let i = 0; i < 3 && pool.length > 0; i += 1) {
    const idx = (seed + i * 7) % pool.length;
    const item = pool.splice(idx, 1)[0];
    chosen.push({
      id: item.id,
      title: item.title,
      type: item.type,
      target: item.target,
      progress: 0,
      xpReward: item.xpReward,
      claimed: false,
    });
  }
  return chosen;
}

function ensureBadge(user, badgeId, newBadges) {
  const existing = (user.badges || []).some((b) => b.id === badgeId);
  if (!existing) {
    user.badges.push({ id: badgeId, unlockedAt: new Date() });
    newBadges.push(badgeId);
  }
}

export async function syncDailyLoginAndMissions(user) {
  if (!user) return user;
  const today = getUtcDateStr(0);
  const yesterday = getUtcDateStr(-1);
  let dirty = false;

  if (!user.seasonId || user.seasonId !== CURRENT_SEASON.id) {
    user.seasonId = CURRENT_SEASON.id;
    dirty = true;
  }

  const peak = Math.max(user.seasonBestRating || 1200, getHighestRating(user.ratings));
  if (peak !== user.seasonBestRating) {
    user.seasonBestRating = peak;
    dirty = true;
  }

  if (!user.loginStreak?.lastDate) {
    user.loginStreak = { count: 1, lastDate: today };
    user.xp = (user.xp || 0) + 25;
    dirty = true;
  } else if (user.loginStreak.lastDate !== today) {
    const nextCount = user.loginStreak.lastDate === yesterday ? (user.loginStreak.count || 0) + 1 : 1;
    user.loginStreak = { count: nextCount, lastDate: today };
    user.xp = (user.xp || 0) + 25;
    dirty = true;
  }

  if (user.dailyMissions?.date !== today || !user.dailyMissions?.missions?.length) {
    user.dailyMissions = {
      date: today,
      missions: pickDailyMissions(today),
    };
    dirty = true;
  }

  if ((user.loginStreak?.count || 0) >= 5 || (user.missionsClaimedTotal || 0) >= 5) {
    const tmp = [];
    ensureBadge(user, 'daily-grinder', tmp);
    if (tmp.length > 0) dirty = true;
  }

  if (dirty) {
    await user.save();
  }
  return user;
}

function advanceMissions(user, eventTypes = []) {
  if (!user.dailyMissions?.missions?.length) return;
  for (const m of user.dailyMissions.missions) {
    if (eventTypes.includes(m.type) && m.progress < m.target) {
      m.progress = Math.min(m.target, m.progress + 1);
    }
  }
}

export async function recordSolveProgression({ userId, problem, isMatch = false, solveTimeMs = 0 }) {
  if (!userId || !problem) return { xpEarned: 0, newBadges: [] };
  const user = await User.findById(userId);
  if (!user) return { xpEarned: 0, newBadges: [] };

  await syncDailyLoginAndMissions(user);

  const cls = getClassForTopics(problem.topics || []);
  if (!user.classStats) user.classStats = {};
  const nextCount = (user.classStats[cls.id] || 0) + 1;
  user.classStats[cls.id] = nextCount;

  const diffXp =
    problem.difficulty === 'hard'
      ? isMatch ? 75 : 40
      : problem.difficulty === 'medium'
        ? isMatch ? 50 : 25
        : isMatch ? 30 : 15;

  user.xp = (user.xp || 0) + diffXp;

  const missionEvents = ['solve_any'];
  if (problem.difficulty === 'medium') missionEvents.push('solve_medium');
  advanceMissions(user, missionEvents);

  const newBadges = [];
  if (nextCount >= 10) ensureBadge(user, `${cls.id}-10`, newBadges);
  if (nextCount >= 50) ensureBadge(user, `${cls.id}-50`, newBadges);
  if (nextCount >= 100) ensureBadge(user, `${cls.id}-100`, newBadges);

  if (problem.difficulty === 'hard' && solveTimeMs > 0 && solveTimeMs <= 5 * 60 * 1000) {
    ensureBadge(user, 'speedrunner', newBadges);
  }

  await user.save();
  return { xpEarned: diffXp, newBadges };
}

export async function recordMatchEndProgression({
  userId,
  timeControl,
  won,
  isDraw,
  gotFirstBlood = false,
  wasComeback = false,
  wrongCount = 0,
}) {
  if (!userId) return { xpEarned: 0, newBadges: [] };
  const user = await User.findById(userId);
  if (!user) return { xpEarned: 0, newBadges: [] };

  await syncDailyLoginAndMissions(user);

  const xpEarned = won ? 95 : isDraw ? 45 : 30;
  user.xp = (user.xp || 0) + xpEarned;

  const peak = Math.max(user.seasonBestRating || 1200, getHighestRating(user.ratings));
  user.seasonBestRating = peak;

  const missionEvents = ['play_match'];
  if (won) {
    missionEvents.push('win_match');
    if (timeControl === 'rapid') missionEvents.push('win_rapid');
  }
  if (gotFirstBlood) missionEvents.push('first_blood');
  advanceMissions(user, missionEvents);

  const newBadges = [];
  if (gotFirstBlood) ensureBadge(user, 'first-blood', newBadges);
  if (won && wrongCount === 0) ensureBadge(user, 'flawless', newBadges);
  if (won && wasComeback) ensureBadge(user, 'comeback', newBadges);
  if ((user.winStreak || 0) >= 3) ensureBadge(user, 'streak-3', newBadges);
  if ((user.winStreak || 0) >= 5) ensureBadge(user, 'streak-5', newBadges);
  if ((user.winStreak || 0) >= 10) ensureBadge(user, 'streak-10', newBadges);

  await user.save();
  return { xpEarned, newBadges };
}

export async function claimDailyMission({ userId, missionId }) {
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');

  await syncDailyLoginAndMissions(user);

  const mission = (user.dailyMissions?.missions || []).find((m) => m.id === missionId);
  if (!mission) {
    const err = new Error('Mission not found for today');
    err.statusCode = 404;
    throw err;
  }
  if (mission.claimed) {
    const err = new Error('Mission already claimed');
    err.statusCode = 400;
    throw err;
  }
  if (mission.progress < mission.target) {
    const err = new Error('Mission is not completed yet');
    err.statusCode = 400;
    throw err;
  }

  mission.claimed = true;
  user.xp = (user.xp || 0) + mission.xpReward;
  user.missionsClaimedTotal = (user.missionsClaimedTotal || 0) + 1;

  const newBadges = [];
  if (user.missionsClaimedTotal >= 5) {
    ensureBadge(user, 'daily-grinder', newBadges);
  }

  await user.save();
  return { user, xpEarned: mission.xpReward, newBadges };
}
