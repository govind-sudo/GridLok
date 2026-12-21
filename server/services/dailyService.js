import crypto from 'crypto';
import mongoose from 'mongoose';
import {
  DAILY_BASE_XP,
  DAILY_DIFFICULTY_SCHEDULE,
  DAILY_FREEZE_INTERVAL_DAYS,
  DAILY_MAX_FREEZES,
  DAILY_NO_REPEAT_DAYS,
  DAILY_STREAK_MILESTONE_XP,
  DAILY_TOP10_BONUS_XP,
  DAILY_WRONG_PENALTY_MS,
  getWeeklyPointsForRank,
} from '../../config/daily.js';
import {
  addDaysToDateKey,
  getISTDateKey,
  getISTWeekday,
} from '../../config/istTime.js';
import { getClassForTopics } from '../../config/progression.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyAuditLog from '../models/DailyAuditLog.js';
import DailyChallenge from '../models/DailyChallenge.js';
import DailyLock from '../models/DailyLock.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';
import { computeCodeSimilarity, computeSubmissionSuspicion, tokenizeNormalized } from './antiCheat.js';
import { logger } from './logger.js';
import { getRedisClient } from './redis.js';

let ioInstance = null;

export function setDailyIo(io) {
  ioInstance = io;
}

export function getDailyIo() {
  return ioInstance;
}

export function computeNormalizedCodeHash(code) {
  const normalized = tokenizeNormalized(code || '').join(' ');
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function computeRankingTimeMs({ startedAt, solvedAt, wrongSubmissions = 0 }) {
  const startMs = new Date(startedAt).getTime();
  const solveMs = new Date(solvedAt).getTime();
  const rawDurationMs = Math.max(0, solveMs - startMs);
  const penaltyMs = Math.max(0, Number(wrongSubmissions) || 0) * DAILY_WRONG_PENALTY_MS;
  return {
    rawDurationMs,
    solveTimeMs: rawDurationMs + penaltyMs,
  };
}

export function sortDailyLeaderboardAttempts(attempts = []) {
  return [...attempts].sort((a, b) => {
    const timeA = a.solveTimeMs ?? Number.MAX_SAFE_INTEGER;
    const timeB = b.solveTimeMs ?? Number.MAX_SAFE_INTEGER;
    if (timeA !== timeB) return timeA - timeB;
    const wrongA = a.wrongSubmissions ?? 0;
    const wrongB = b.wrongSubmissions ?? 0;
    if (wrongA !== wrongB) return wrongA - wrongB;
    const solvedA = a.solvedAt ? new Date(a.solvedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const solvedB = b.solvedAt ? new Date(b.solvedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return solvedA - solvedB;
  });
}

/**
 * Computes the updated dailyStreak object from IST date keys only (never raw timestamps).
 */
export function computeNextDailyStreak({ dailyStreak = {}, dateKey }) {
  const prevCurrent = Number(dailyStreak.current) || 0;
  const prevBest = Number(dailyStreak.best) || 0;
  const lastSolved = dailyStreak.lastSolvedDateKey || '';
  let freezes = Math.max(0, Math.min(DAILY_MAX_FREEZES, Number(dailyStreak.freezes) || 0));
  const frozenDateKeys = Array.isArray(dailyStreak.frozenDateKeys)
    ? [...dailyStreak.frozenDateKeys]
    : [];

  if (lastSolved === dateKey) {
    return {
      dailyStreak: {
        current: prevCurrent,
        best: prevBest,
        lastSolvedDateKey: lastSolved,
        freezes,
        frozenDateKeys,
      },
      sameDay: true,
      freezeUsed: false,
      freezeUsedDateKey: null,
      freezeEarned: false,
    };
  }

  const yesterdayKey = addDaysToDateKey(dateKey, -1);
  const twoDaysAgoKey = addDaysToDateKey(dateKey, -2);

  let nextCurrent = 1;
  let freezeUsed = false;
  let freezeUsedDateKey = null;

  if (lastSolved === yesterdayKey) {
    nextCurrent = prevCurrent + 1;
  } else if (lastSolved === twoDaysAgoKey && freezes > 0) {
    freezes -= 1;
    nextCurrent = prevCurrent + 1;
    freezeUsed = true;
    freezeUsedDateKey = yesterdayKey;
    if (!frozenDateKeys.includes(yesterdayKey)) {
      frozenDateKeys.push(yesterdayKey);
    }
  } else {
    nextCurrent = 1;
  }

  const nextBest = Math.max(prevBest, nextCurrent);
  let freezeEarned = false;
  if (nextCurrent > 0 && nextCurrent % DAILY_FREEZE_INTERVAL_DAYS === 0 && freezes < DAILY_MAX_FREEZES) {
    freezes += 1;
    freezeEarned = true;
  }

  return {
    dailyStreak: {
      current: nextCurrent,
      best: nextBest,
      lastSolvedDateKey: dateKey,
      freezes,
      frozenDateKeys: frozenDateKeys.slice(-90),
    },
    sameDay: false,
    freezeUsed,
    freezeUsedDateKey,
    freezeEarned,
  };
}

function addUniqueBadge(user, badgeId, newlyUnlocked) {
  if (!user.badges) user.badges = [];
  if (!user.badges.some((b) => b.id === badgeId)) {
    user.badges.push({ id: badgeId, unlockedAt: new Date() });
    newlyUnlocked.push(badgeId);
  }
}

export async function awardDailySolveRewards({
  userId,
  attemptId,
  dateKey,
  problem,
  wrongSubmissions = 0,
}) {
  // Atomic idempotency claim so rewards are granted at most once per user per dateKey
  const claimedAttempt = await DailyAttempt.findOneAndUpdate(
    { _id: attemptId, user: userId, dateKey, rewardGranted: { $ne: true } },
    { $set: { rewardGranted: true } },
    { new: true }
  );

  const user = await User.findById(userId);
  if (!user) {
    return {
      alreadyGranted: true,
      xpEarned: 0,
      newBadges: [],
      dailyStreak: { current: 0, best: 0, freezes: 0 },
    };
  }

  if (!claimedAttempt) {
    return {
      alreadyGranted: true,
      xpEarned: 0,
      newBadges: [],
      dailyStreak: user.dailyStreak || { current: 0, best: 0, freezes: 0 },
    };
  }

  const streakResult = computeNextDailyStreak({
    dailyStreak: user.dailyStreak || {},
    dateKey,
  });
  user.dailyStreak = streakResult.dailyStreak;
  if (!streakResult.sameDay) {
    user.totalDailySolved = (user.totalDailySolved || 0) + 1;
  }

  const baseXp = DAILY_BASE_XP[problem?.difficulty] || 60;
  const milestoneXp = !streakResult.sameDay
    ? DAILY_STREAK_MILESTONE_XP[streakResult.dailyStreak.current] || 0
    : 0;
  const xpEarned = baseXp + milestoneXp;

  user.xp = (user.xp || 0) + xpEarned;

  if (problem) {
    const cls = getClassForTopics(problem.topics || []);
    if (!user.classStats) user.classStats = {};
    user.classStats[cls.id] = (user.classStats[cls.id] || 0) + 1;
  }

  if (user.dailyMissions?.missions?.length) {
    const events = ['solve_any'];
    if (problem?.difficulty === 'medium') events.push('solve_medium');
    for (const m of user.dailyMissions.missions) {
      if (events.includes(m.type) && m.progress < m.target) {
        m.progress = Math.min(m.target, m.progress + 1);
      }
    }
  }

  const newBadges = [];
  addUniqueBadge(user, 'daily-starter', newBadges);
  if (streakResult.dailyStreak.current >= 7) addUniqueBadge(user, 'week-warrior', newBadges);
  if (streakResult.dailyStreak.current >= 14) addUniqueBadge(user, 'fortnight', newBadges);
  if (streakResult.dailyStreak.current >= 30) addUniqueBadge(user, 'monthly-legend', newBadges);
  if (streakResult.dailyStreak.current >= 100) addUniqueBadge(user, 'centurion', newBadges);
  if (wrongSubmissions === 0) addUniqueBadge(user, 'perfect-day', newBadges);

  await user.save();

  await DailyAttempt.updateOne(
    { _id: attemptId },
    {
      $set: {
        xpAwarded: xpEarned,
        badgesAwarded: newBadges,
      },
    }
  );

  return {
    alreadyGranted: false,
    xpEarned,
    baseXp,
    milestoneXp,
    newBadges,
    freezeUsed: streakResult.freezeUsed,
    freezeEarned: streakResult.freezeEarned,
    dailyStreak: user.dailyStreak,
  };
}

export async function evaluateDailySubmissionAntiCheat({
  dateKey,
  attempt,
  problem,
  code,
  codeHash,
}) {
  const events = attempt.antiCheatEvents || [];
  const nowMs = Date.now();
  const solveTimeMs = Math.max(0, nowMs - new Date(attempt.startedAt).getTime());

  const { suspicionScore, suspicionReasons } = computeSubmissionSuspicion({
    difficulty: problem?.difficulty || 'medium',
    solveTimeMs,
    userEvents: events,
    nowMs,
  });

  const reasons = [...suspicionReasons];
  let maxSim = 0;

  const existingSolved = await DailyAttempt.find({
    dateKey,
    status: 'solved',
    user: { $ne: attempt.user },
    excludedFromLeaderboard: { $ne: true },
  })
    .select('+submittedCode codeHash user')
    .limit(100)
    .lean();

  for (const other of existingSolved) {
    if (codeHash && other.codeHash && other.codeHash === codeHash) {
      maxSim = Math.max(maxSim, 1);
      reasons.push('Identical normalized solution hash');
      break;
    }
    if (other.submittedCode) {
      const sim = computeCodeSimilarity(code, other.submittedCode);
      if (sim > maxSim) maxSim = sim;
      if (sim >= 0.85) {
        reasons.push(`High solution similarity (${Math.round(sim * 100)}%)`);
        break;
      }
    }
  }

  const flagged = suspicionScore >= 60 || maxSim >= 0.85 || reasons.some((r) => r.includes('hash'));
  return {
    flagged,
    reviewStatus: flagged ? 'under review' : 'none',
    flagReason: flagged ? reasons.join('; ') : '',
    similarityScore: maxSim,
  };
}

export async function pickAutoDailyProblem(
  dateKey,
  extraExcludedIds = [],
  { strictNoReuse = false } = {}
) {
  const windowStart = addDaysToDateKey(dateKey, -DAILY_NO_REPEAT_DAYS);
  const windowEnd = addDaysToDateKey(dateKey, DAILY_NO_REPEAT_DAYS);

  const recentChallenges = await DailyChallenge.find({
    dateKey: { $gte: windowStart, $lte: windowEnd },
  })
    .select('problem')
    .lean();
  const usedIds = [...recentChallenges.map((c) => c.problem), ...extraExcludedIds];

  const targetDiff = DAILY_DIFFICULTY_SCHEDULE[getISTWeekday(dateKey)] || 'medium';

  const baseActiveFilter = {
    isActive: { $ne: false },
    status: { $nin: ['draft', 'disabled'] },
  };

  let candidates = await Problem.find({
    ...baseActiveFilter,
    difficulty: targetDiff,
    _id: { $nin: usedIds },
  })
    .sort({ number: 1 })
    .lean();

  if (candidates.length === 0) {
    candidates = await Problem.find({
      ...baseActiveFilter,
      _id: { $nin: usedIds },
    })
      .sort({ number: 1 })
      .lean();
  }

  if (candidates.length === 0 && !strictNoReuse) {
    candidates = await Problem.find(baseActiveFilter)
      .sort({ number: 1 })
      .lean();
  }

  if (candidates.length === 0) {
    return null;
  }

  // Deterministic pick per dateKey so repeated calls stay predictable
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return candidates[hash % candidates.length];
}

export async function pushAdminQueueEmptyNotification(dateKey, problemTitle) {
  const admins = await User.find({ role: 'admin', isBanned: { $ne: true } });
  const notifId = `queue-empty-${dateKey}`;
  for (const admin of admins) {
    const exists = (admin.notifications || []).some((n) => n.id === notifId);
    if (!exists) {
      admin.notifications.unshift({
        id: notifId,
        type: 'queue_empty_warning',
        title: 'Daily Queue Empty Warning',
        message: `Queue ran empty for ${dateKey}. Auto-picked "${problemTitle}". Schedule upcoming problems in /admin.`,
        dateKey,
        read: false,
        createdAt: new Date(),
      });
      admin.notifications = admin.notifications.slice(0, 30);
      await admin.save();
    }
  }
}

export async function ensureDailyForDate(dateKey, { now = new Date() } = {}) {
  const todayKey = getISTDateKey(now);
  let daily = await DailyChallenge.findOne({ dateKey });

  if (daily) {
    if (dateKey === todayKey) {
      const scheduledProblem = await Problem.findById(daily.problem)
        .select('status isActive title')
        .lean();

      // Drafts or disabled problems must NEVER go live on Daily Challenge
      if (
        !scheduledProblem ||
        scheduledProblem.isActive === false ||
        scheduledProblem.status === 'draft' ||
        scheduledProblem.status === 'disabled'
      ) {
        const picked = await pickAutoDailyProblem(dateKey);
        if (picked) {
          daily.problem = picked._id;
          daily.source = 'auto';
          daily.status = 'live';
          await daily.save();

          await DailyAuditLog.create({
            action: 'auto_fill',
            dateKey,
            problemId: picked._id,
            details: `Scheduled draft/unavailable problem skipped; auto-picked "${picked.title}"`,
            reason: 'Unpublished draft cannot go live',
            performedBy: null,
          });
          await pushAdminQueueEmptyNotification(dateKey, picked.title);
          return { daily, autoFilled: true };
        }
      } else if (daily.status !== 'live') {
        daily.status = 'live';
        await daily.save();
      }
    } else if (dateKey < todayKey && daily.status !== 'ended') {
      await finalizeDailyDay(dateKey);
      daily = await DailyChallenge.findOne({ dateKey });
    }
    return { daily, autoFilled: false };
  }

  if (dateKey !== todayKey) {
    return { daily: null, autoFilled: false };
  }

  const picked = await pickAutoDailyProblem(dateKey);
  if (!picked) {
    return { daily: null, autoFilled: false };
  }

  let autoFilled = false;
  try {
    daily = await DailyChallenge.create({
      dateKey,
      problem: picked._id,
      createdBy: null,
      source: 'auto',
      status: 'live',
      stats: { participants: 0, solvers: 0 },
    });
    autoFilled = true;

    await DailyAuditLog.create({
      action: 'auto_fill',
      dateKey,
      problemId: picked._id,
      details: `Auto-filled empty daily slot with "${picked.title}" (${picked.difficulty})`,
      reason: 'Queue ran empty',
      performedBy: null,
    });

    await pushAdminQueueEmptyNotification(dateKey, picked.title);
  } catch (err) {
    if (err?.code === 11000) {
      daily = await DailyChallenge.findOne({ dateKey });
      autoFilled = false;
    } else {
      throw err;
    }
  }

  return { daily, autoFilled };
}

export async function finalizeDailyDay(dateKey) {
  const daily = await DailyChallenge.findOne({ dateKey });
  if (!daily) {
    return { finalized: false, dateKey, reason: 'no_challenge' };
  }

  if (daily.finalizedAt && daily.status === 'ended') {
    return { finalized: false, dateKey, reason: 'already_finalized' };
  }

  // Mark unfinished started attempts as failed
  await DailyAttempt.updateMany(
    { dateKey, status: 'started' },
    { $set: { status: 'failed' } }
  );

  const solvedAttempts = await DailyAttempt.find({
    dateKey,
    status: 'solved',
    excludedFromLeaderboard: { $ne: true },
    reviewStatus: { $nin: ['under review', 'voided'] },
  }).lean();

  const sorted = sortDailyLeaderboardAttempts(solvedAttempts);

  for (let i = 0; i < sorted.length; i += 1) {
    const rank = i + 1;
    const attempt = sorted[i];
    const pts = getWeeklyPointsForRank(rank);

    await DailyAttempt.updateOne(
      { _id: attempt._id },
      { $set: { leaderboardPoints: pts } }
    );

    if (rank <= 10) {
      const claimedTop10 = await DailyAttempt.findOneAndUpdate(
        { _id: attempt._id, top10BonusGranted: { $ne: true } },
        { $set: { top10BonusGranted: true } },
        { new: true }
      );

      if (claimedTop10) {
        const user = await User.findById(attempt.user);
        if (user) {
          user.xp = (user.xp || 0) + DAILY_TOP10_BONUS_XP;
          const newly = [];
          if (rank <= 3) {
            addUniqueBadge(user, 'speed-demon', newly);
          }
          await user.save();
          if (newly.length > 0) {
            await DailyAttempt.updateOne(
              { _id: attempt._id },
              { $addToSet: { badgesAwarded: { $each: newly } } }
            );
          }
        }
      }
    }
  }

  daily.status = 'ended';
  daily.finalizedAt = new Date();
  await daily.save();

  return { finalized: true, dateKey, rankedCount: sorted.length };
}

export async function acquireDailyLock(jobKey) {
  const redis = getRedisClient();
  if (redis) {
    const res = await redis.set(`daily:lock:${jobKey}`, String(Date.now()), 'PX', 120000, 'NX');
    return res === 'OK';
  }

  try {
    await DailyLock.create({ jobKey, lockedAt: new Date() });
    return true;
  } catch (err) {
    if (err?.code === 11000) {
      return false;
    }
    throw err;
  }
}

export async function releaseDailyLock(jobKey) {
  const redis = getRedisClient();
  if (redis) {
    await redis.del(`daily:lock:${jobKey}`).catch(() => {});
    return;
  }
  await DailyLock.deleteOne({ jobKey }).catch(() => {});
}

/**
 * Idempotent daily rollover executed at 00:00 IST and at server startup.
 */
export async function runDailyRollover({ now = new Date(), useLock = true } = {}) {
  const todayKey = getISTDateKey(now);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const lockKey = `rollover:${todayKey}`;

  if (useLock) {
    const acquired = await acquireDailyLock(lockKey);
    if (!acquired) {
      logger.info({ todayKey }, 'Daily rollover skipped; lock held by another instance');
      return { skipped: true, todayKey };
    }
  }

  try {
    // Finalize yesterday and any earlier unfinalized live/scheduled challenges
    const stalePast = await DailyChallenge.find({
      dateKey: { $lt: todayKey },
      $or: [{ status: { $ne: 'ended' } }, { finalizedAt: null }],
    })
      .select('dateKey')
      .lean();

    const finalizedKeys = [];
    for (const doc of stalePast) {
      const r = await finalizeDailyDay(doc.dateKey);
      if (r.finalized) finalizedKeys.push(doc.dateKey);
    }

    const ensured = await ensureDailyForDate(todayKey, { now });

    if (ioInstance && ensured.daily) {
      ioInstance.emit('daily:new_challenge', {
        dateKey: todayKey,
        problemId: String(ensured.daily.problem),
        source: ensured.daily.source,
      });
    }

    logger.info(
      { todayKey, yesterdayKey, finalizedKeys, autoFilled: ensured.autoFilled },
      'Daily rollover completed'
    );

    return {
      skipped: false,
      todayKey,
      yesterdayKey,
      finalizedKeys,
      autoFilled: ensured.autoFilled,
      dailyChallengeId: ensured.daily ? String(ensured.daily._id) : null,
    };
  } finally {
    if (useLock) {
      await releaseDailyLock(lockKey);
    }
  }
}

export function sanitizeDailyProblemForPlayer(problem) {
  if (!problem) return null;
  const visibleTestCases = (problem.testCases || [])
    .filter((tc) => !tc.isHidden)
    .map((tc, index) => ({
      index,
      input: tc.input,
      explanation: tc.explanation || '',
    }));

  return {
    _id: problem._id,
    number: problem.number ?? 1,
    title: problem.title,
    slug: problem.slug,
    difficulty: problem.difficulty,
    points: problem.points,
    class: problem.class || getClassForTopics(problem.topics || []).id,
    rating: problem.rating ?? 1200,
    acceptance: problem.solveRate ?? 0,
    description: problem.description,
    constraints: problem.constraints,
    examples: problem.examples,
    topics: problem.topics,
    functionName: problem.functionName,
    params: problem.params,
    returnType: problem.returnType,
    compareMode: problem.compareMode,
    starterCode: problem.starterCode,
    visibleTestCases,
    totalTestCases: problem.testCases?.length || 0,
  };
}

export function sanitizeDailyPreview(problem) {
  if (!problem) return null;
  return {
    _id: problem._id,
    number: problem.number ?? 1,
    title: problem.title,
    slug: problem.slug,
    difficulty: problem.difficulty,
    points: problem.points,
    class: problem.class || getClassForTopics(problem.topics || []).id,
    rating: problem.rating ?? 1200,
    topics: problem.topics || [],
  };
}
