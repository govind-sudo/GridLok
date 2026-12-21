import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { getWeeklyPointsForRank } from '../../config/daily.js';
import {
  addDaysToDateKey,
  getISTDateKey,
  getISTHour,
  getISTWeekDateKeys,
  getSecondsUntilISTMidnight,
  isValidDateKey,
} from '../../config/istTime.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { createUserRateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';
import { SUPPORTED_LANGUAGES } from '../services/drivers/index.js';
import {
  awardDailySolveRewards,
  computeNormalizedCodeHash,
  computeRankingTimeMs,
  ensureDailyForDate,
  evaluateDailySubmissionAntiCheat,
  getDailyIo,
  sanitizeDailyPreview,
  sanitizeDailyProblemForPlayer,
  sortDailyLeaderboardAttempts,
} from '../services/dailyService.js';
import {
  evaluateCases,
  JudgeBusyError,
  JudgeCircuitOpenError,
  MAX_CODE_BYTES,
  resolveRunCases,
} from '../services/judge.js';
import { getOrSetCache } from '../services/cache.js';
import { logger } from '../services/logger.js';
import { recordProblemAttempt, updateUserProblemStatus } from '../services/problemStats.js';

const router = Router();
const executionRateLimit = createUserRateLimit({ windowMs: 2000 });

const runSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  code: z
    .string()
    .trim()
    .min(1, 'Code cannot be empty')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_CODE_BYTES, {
      message: 'Code exceeds 64KB limit',
    }),
  dateKey: z.string().optional(),
  practiceAfterEnd: z.boolean().optional(),
  customTestCases: z
    .array(z.object({ input: z.record(z.any()) }))
    .max(10, 'Maximum 10 test cases allowed')
    .optional(),
});

const submitSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  code: z
    .string()
    .trim()
    .min(1, 'Code cannot be empty')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_CODE_BYTES, {
      message: 'Code exceeds 64KB limit',
    }),
  dateKey: z.string().optional(),
  practiceAfterEnd: z.boolean().optional(),
});

const antiCheatSchema = z.object({
  dateKey: z.string().optional(),
  type: z.enum(['tab_switch', 'large_paste']),
  durationMs: z.number().min(0).max(3600000).optional(),
  length: z.number().min(0).max(200000).optional(),
});

async function computeAttemptRank(dateKey, targetAttempt) {
  if (!targetAttempt || targetAttempt.status !== 'solved' || targetAttempt.excludedFromLeaderboard) {
    return null;
  }
  if (targetAttempt.reviewStatus === 'under review' || targetAttempt.reviewStatus === 'voided') {
    return null;
  }

  const betterCount = await DailyAttempt.countDocuments({
    dateKey,
    status: 'solved',
    excludedFromLeaderboard: { $ne: true },
    reviewStatus: { $nin: ['under review', 'voided'] },
    $or: [
      { solveTimeMs: { $lt: targetAttempt.solveTimeMs } },
      {
        solveTimeMs: targetAttempt.solveTimeMs,
        wrongSubmissions: { $lt: targetAttempt.wrongSubmissions },
      },
      {
        solveTimeMs: targetAttempt.solveTimeMs,
        wrongSubmissions: targetAttempt.wrongSubmissions,
        solvedAt: { $lt: targetAttempt.solvedAt },
      },
    ],
  });
  return betterCount + 1;
}

/**
 * GET /api/daily/today
 * Serves today's IST challenge metadata, countdown, streak, and attempt status.
 * Problem statement & editor starter code are withheld until user clicks Start Challenge.
 */
router.get('/today', optionalAuth, async (req, res) => {
  try {
    const now = new Date();
    const dateKey = getISTDateKey(now);
    const baseData = await getOrSetCache(`daily:today:${dateKey}`, 15, async () => {
      const { daily } = await ensureDailyForDate(dateKey, { now });
      if (!daily) return null;
      const problem = await Problem.findById(daily.problem).lean();
      if (!problem) return null;
      return {
        problemId: String(problem._id),
        status: daily.status,
        source: daily.source,
        stats: daily.stats || { participants: 0, solvers: 0 },
        preview: sanitizeDailyPreview(problem),
        playerProblem: sanitizeDailyProblemForPlayer(problem),
      };
    });

    if (!baseData) {
      return res.status(404).json({ message: 'No daily challenge available' });
    }

    let attempt = null;
    if (req.user) {
      const found = await DailyAttempt.findOne({ user: req.user._id, dateKey }).lean();
      if (found) {
        // If emergency replace happened before user solved, align unsolved attempt with active problem
        const replacedBeforeSolve =
          String(found.problem) !== String(baseData.problemId) && found.status !== 'solved';
        attempt = {
          _id: found._id,
          dateKey: found.dateKey,
          problemId: String(replacedBeforeSolve ? baseData.problemId : found.problem),
          startedAt: found.startedAt,
          solvedAt: found.solvedAt,
          solveTimeMs: found.solveTimeMs,
          rawDurationMs: found.rawDurationMs,
          wrongSubmissions: found.wrongSubmissions,
          language: found.language,
          status: replacedBeforeSolve ? 'started' : found.status,
          reviewStatus: found.reviewStatus,
          excludedFromLeaderboard: found.excludedFromLeaderboard,
          xpAwarded: found.xpAwarded || 0,
          badgesAwarded: found.badgesAwarded || [],
        };
      }
    }

    const hasStarted = Boolean(attempt);
    const rank = attempt?.status === 'solved' ? await computeAttemptRank(dateKey, attempt) : null;

    return res.status(200).json({
      dateKey,
      secondsUntilReset: getSecondsUntilISTMidnight(now),
      serverNowMs: now.getTime(),
      status: baseData.status,
      source: baseData.source,
      stats: baseData.stats,
      preview: baseData.preview,
      problem: hasStarted ? baseData.playerProblem : null,
      attempt,
      rank,
      streak: req.user?.dailyStreak || {
        current: 0,
        best: 0,
        lastSolvedDateKey: '',
        freezes: 0,
        frozenDateKeys: [],
      },
      totalDailySolved: req.user?.totalDailySolved ?? 0,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/daily/today error');
    return res.status(500).json({ message: 'Failed to load daily challenge' });
  }
});

/**
 * GET /api/daily/date/:dateKey
 * Loads an ended daily challenge for "practice after the day ends" mode (unranked).
 */
router.get('/date/:dateKey', requireAuth, async (req, res) => {
  try {
    const { dateKey } = req.params;
    const todayKey = getISTDateKey();
    if (!isValidDateKey(dateKey) || dateKey >= todayKey) {
      return res.status(400).json({
        message: 'Practice-after-end is only available for past IST challenge dates',
      });
    }

    const daily = await DailyChallenge.findOne({ dateKey }).lean();
    if (!daily) {
      return res.status(404).json({ message: 'No daily challenge recorded for that date' });
    }

    const problem = await Problem.findById(daily.problem).lean();
    if (!problem) {
      return res.status(404).json({ message: 'Challenge problem not found' });
    }

    const attempt = await DailyAttempt.findOne({ user: req.user._id, dateKey }).lean();

    return res.status(200).json({
      dateKey,
      practiceAfterEnd: true,
      status: daily.status,
      stats: daily.stats || { participants: 0, solvers: 0 },
      preview: sanitizeDailyPreview(problem),
      problem: sanitizeDailyProblemForPlayer(problem),
      attempt: attempt
        ? {
            status: attempt.status,
            solveTimeMs: attempt.solveTimeMs,
            wrongSubmissions: attempt.wrongSubmissions,
          }
        : null,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/daily/date/:dateKey error');
    return res.status(500).json({ message: 'Failed to load past daily challenge' });
  }
});

/**
 * POST /api/daily/start
 * Records startedAt on server (first open) and unlocks the problem statement & editor.
 */
router.post('/start', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const dateKey = getISTDateKey(now);
    const { daily } = await ensureDailyForDate(dateKey, { now });

    if (!daily || daily.status === 'ended') {
      return res.status(400).json({ message: 'Today challenge is not active' });
    }

    const problem = await Problem.findById(daily.problem).lean();
    if (!problem) {
      return res.status(404).json({ message: 'Daily problem not found' });
    }

    let attempt = await DailyAttempt.findOne({ user: req.user._id, dateKey });
    let isNewParticipant = false;

    if (!attempt) {
      try {
        attempt = await DailyAttempt.create({
          user: req.user._id,
          dateKey,
          problem: problem._id,
          startedAt: now,
          status: 'started',
          language: req.user.preferences?.defaultLanguage || 'javascript',
        });
        isNewParticipant = true;
      } catch (err) {
        if (err?.code === 11000) {
          attempt = await DailyAttempt.findOne({ user: req.user._id, dateKey });
        } else {
          throw err;
        }
      }
    } else if (String(attempt.problem) !== String(problem._id) && attempt.status !== 'solved') {
      // Problem was emergency replaced while unsolved: start cleanly on new problem
      attempt.problem = problem._id;
      attempt.startedAt = now;
      attempt.wrongSubmissions = 0;
      attempt.excludedFromLeaderboard = false;
      attempt.status = 'started';
      await attempt.save();
    }

    if (isNewParticipant) {
      const updatedDaily = await DailyChallenge.findByIdAndUpdate(
        daily._id,
        { $inc: { 'stats.participants': 1 } },
        { new: true }
      ).lean();

      const io = getDailyIo();
      if (io && updatedDaily) {
        io.emit('daily:stats_update', {
          dateKey,
          stats: updatedDaily.stats,
        });
      }
    }

    const freshDaily = await DailyChallenge.findById(daily._id).select('stats status').lean();

    return res.status(200).json({
      dateKey,
      secondsUntilReset: getSecondsUntilISTMidnight(now),
      serverNowMs: now.getTime(),
      stats: freshDaily?.stats || daily.stats,
      problem: sanitizeDailyProblemForPlayer(problem),
      attempt: {
        _id: attempt._id,
        dateKey: attempt.dateKey,
        problemId: String(attempt.problem),
        startedAt: attempt.startedAt,
        solvedAt: attempt.solvedAt,
        solveTimeMs: attempt.solveTimeMs,
        rawDurationMs: attempt.rawDurationMs,
        wrongSubmissions: attempt.wrongSubmissions,
        language: attempt.language,
        status: attempt.status,
      },
    });
  } catch (error) {
    logger.error({ err: error.message }, 'POST /api/daily/start error');
    return res.status(500).json({ message: 'Failed to start daily challenge' });
  }
});

/**
 * POST /api/daily/anticheat
 * Logs tab_switch and large_paste telemetry events during an active daily attempt.
 */
router.post('/anticheat', requireAuth, validateBody(antiCheatSchema), async (req, res) => {
  try {
    const dateKey = req.body.dateKey || getISTDateKey();
    if (dateKey !== getISTDateKey()) {
      return res.status(200).json({ ignored: true });
    }

    await DailyAttempt.updateOne(
      { user: req.user._id, dateKey, status: 'started' },
      {
        $push: {
          antiCheatEvents: {
            $each: [
              {
                type: req.body.type,
                timestamp: new Date(),
                durationMs: Math.max(0, Number(req.body.durationMs) || 0),
                length: Math.max(0, Number(req.body.length) || 0),
              },
            ],
            $slice: -100,
          },
        },
      }
    );

    return res.status(200).json({ ok: true });
  } catch (error) {
    logger.warn({ err: error.message }, 'Daily anti-cheat log error');
    return res.status(500).json({ message: 'Failed to log anti-cheat event' });
  }
});

/**
 * POST /api/daily/run
 * Runs visible + custom test cases via the shared evaluateCases evaluator.
 */
router.post('/run', requireAuth, executionRateLimit, validateBody(runSchema), async (req, res) => {
  try {
    const now = new Date();
    const todayKey = getISTDateKey(now);
    const targetKey = req.body.dateKey || todayKey;
    const isPracticeAfterEnd = Boolean(req.body.practiceAfterEnd);

    if (!isValidDateKey(targetKey)) {
      return res.status(400).json({ message: 'Invalid dateKey' });
    }

    if (targetKey !== todayKey) {
      if (!isPracticeAfterEnd || targetKey > todayKey) {
        return res.status(400).json({
          message: 'Daily submission window closed at 23:59:59 IST',
          dayEnded: true,
        });
      }
    }

    const daily = await DailyChallenge.findOne({ dateKey: targetKey }).lean();
    if (!daily) {
      return res.status(404).json({ message: 'Daily challenge not found' });
    }

    if (targetKey === todayKey && !isPracticeAfterEnd) {
      const attempt = await DailyAttempt.findOne({ user: req.user._id, dateKey: todayKey }).lean();
      if (!attempt) {
        return res.status(400).json({ message: 'Click Start Challenge before running code' });
      }
    }

    const problem = await Problem.findById(daily.problem).lean();
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    const casesToRun = resolveRunCases(problem, req.body.customTestCases);
    const execution = await evaluateCases(problem, req.body.code, req.body.language, casesToRun, {
      userId: req.user._id,
      source: 'daily',
    });

    return res.status(200).json({
      mode: 'run',
      dateKey: targetKey,
      status: execution.status,
      passed: execution.passed,
      passedCount: execution.passedCount,
      totalCount: execution.totalCount,
      customCount: execution.customCount,
      runtimeMs: execution.runtimeMs,
      compileError: execution.compileError,
      cases: execution.cases,
    });
  } catch (error) {
    if (error instanceof JudgeCircuitOpenError) {
      return res.status(503).json({
        message: 'Judge service is temporarily recovering. Please retry shortly.',
        circuitOpen: true,
      });
    }
    if (error instanceof JudgeBusyError) {
      return res.status(503).json({
        message: error.message || 'Judge busy, retrying',
        busy: true,
        position: error.position ?? null,
      });
    }
    logger.error({ err: error.message }, 'POST /api/daily/run error');
    return res.status(500).json({ message: error.message || 'Execution failed' });
  }
});

/**
 * POST /api/daily/submit
 * Submits solution via shared evaluateCases. Enforces 23:59:59 IST cutoff & 30s wrong penalties.
 */
router.post('/submit', requireAuth, executionRateLimit, validateBody(submitSchema), async (req, res) => {
  try {
    const now = new Date();
    const todayKey = getISTDateKey(now);
    const targetKey = req.body.dateKey || todayKey;
    const isPracticeAfterEnd = Boolean(req.body.practiceAfterEnd);

    if (!isValidDateKey(targetKey)) {
      return res.status(400).json({ message: 'Invalid dateKey' });
    }

    // Reject ranked submissions outside today's IST 00:00:00 - 23:59:59 window
    if (targetKey !== todayKey) {
      if (!isPracticeAfterEnd || targetKey > todayKey) {
        return res.status(400).json({
          message: 'Daily Challenge closed at 23:59:59 IST. Use Practice After End mode (unranked).',
          dayEnded: true,
        });
      }

      const pastDaily = await DailyChallenge.findOne({ dateKey: targetKey }).lean();
      if (!pastDaily) {
        return res.status(404).json({ message: 'Past daily challenge not found' });
      }
      const pastProblem = await Problem.findById(pastDaily.problem).lean();
      if (!pastProblem) {
        return res.status(404).json({ message: 'Problem not found' });
      }

      const allPastCases = pastProblem.testCases.map((tc) => ({
        input: tc.input,
        expected: tc.expected,
        isHidden: Boolean(tc.isHidden),
        hasExpected: true,
      }));

      const execution = await evaluateCases(
        pastProblem,
        req.body.code,
        req.body.language,
        allPastCases,
        { userId: req.user._id, source: 'daily' }
      );
      const rawFailure = execution.cases.find((c) => c.hasExpected && c.status !== 'passed') || null;
      const firstFailure = rawFailure
        ? rawFailure.isHidden
          ? { index: rawFailure.index, isHidden: true, status: rawFailure.status }
          : rawFailure
        : null;

      recordProblemAttempt({
        problemId: pastProblem._id,
        passed: execution.passed,
        solveTimeMs: execution.runtimeMs,
      });
      updateUserProblemStatus({
        userId: req.user._id,
        problemId: pastProblem._id,
        passed: execution.passed,
        runtimeMs: execution.runtimeMs,
      });

      return res.status(200).json({
        mode: 'submit',
        practiceAfterEnd: true,
        dateKey: targetKey,
        status: execution.status,
        passed: execution.passed,
        passedCount: execution.passedCount,
        totalCount: execution.totalCount,
        runtimeMs: execution.runtimeMs,
        compileError: execution.compileError,
        firstFailure,
        cases: execution.cases,
      });
    }

    // Today's ranked submission flow
    if (
      process.env.REQUIRE_EMAIL_VERIFICATION !== 'false' &&
      !req.user?.emailVerified
    ) {
      return res.status(403).json({
        message: 'Verify your email address to join the Daily Leaderboard (you can still use Practice or Run).',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    const { daily } = await ensureDailyForDate(todayKey, { now });
    if (!daily || daily.status === 'ended') {
      return res.status(400).json({ message: 'Today challenge is not active', dayEnded: true });
    }

    const problem = await Problem.findById(daily.problem).lean();
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    const attempt = await DailyAttempt.findOne({ user: req.user._id, dateKey: todayKey });
    if (!attempt) {
      return res.status(400).json({ message: 'Click Start Challenge before submitting' });
    }

    if (attempt.status === 'solved' && !attempt.excludedFromLeaderboard) {
      return res.status(409).json({
        message: 'You have already completed today ranked Daily Challenge',
      });
    }

    const allCases = problem.testCases.map((tc) => ({
      input: tc.input,
      expected: tc.expected,
      isHidden: Boolean(tc.isHidden),
      hasExpected: true,
    }));

    const execution = await evaluateCases(problem, req.body.code, req.body.language, allCases, {
      userId: req.user._id,
      source: 'daily',
    });
    const rawFailure = execution.cases.find((c) => c.hasExpected && c.status !== 'passed') || null;
    const firstFailure = rawFailure
      ? rawFailure.isHidden
        ? { index: rawFailure.index, isHidden: true, status: rawFailure.status }
        : rawFailure
      : null;

    recordProblemAttempt({
      problemId: problem._id,
      passed: execution.passed,
      solveTimeMs: execution.runtimeMs,
    });
    updateUserProblemStatus({
      userId: req.user._id,
      problemId: problem._id,
      passed: execution.passed,
      runtimeMs: execution.runtimeMs,
    });

    if (!execution.passed) {
      attempt.wrongSubmissions = (attempt.wrongSubmissions || 0) + 1;
      attempt.language = req.body.language;
      await attempt.save();

      return res.status(200).json({
        mode: 'submit',
        dateKey: todayKey,
        status: execution.status,
        passed: false,
        passedCount: execution.passedCount,
        totalCount: execution.totalCount,
        runtimeMs: execution.runtimeMs,
        compileError: execution.compileError,
        firstFailure,
        cases: execution.cases,
        attempt: {
          status: attempt.status,
          startedAt: attempt.startedAt,
          wrongSubmissions: attempt.wrongSubmissions,
        },
      });
    }

    // Re-check midnight boundary after Judge0 finishes
    if (getISTDateKey(new Date()) !== todayKey) {
      return res.status(400).json({
        message: 'Daily submission arrived after 23:59:59 IST reset',
        dayEnded: true,
      });
    }

    const solvedAt = new Date();
    const { rawDurationMs, solveTimeMs } = computeRankingTimeMs({
      startedAt: attempt.startedAt,
      solvedAt,
      wrongSubmissions: attempt.wrongSubmissions,
    });
    const codeHash = computeNormalizedCodeHash(req.body.code);

    const antiCheat = await evaluateDailySubmissionAntiCheat({
      dateKey: todayKey,
      attempt,
      problem,
      code: req.body.code,
      codeHash,
    });

    attempt.problem = problem._id;
    attempt.solvedAt = solvedAt;
    attempt.solveTimeMs = solveTimeMs;
    attempt.rawDurationMs = rawDurationMs;
    attempt.language = req.body.language;
    attempt.status = 'solved';
    attempt.codeHash = codeHash;
    attempt.submittedCode = req.body.code;
    attempt.reviewStatus = antiCheat.reviewStatus;
    attempt.flagReason = antiCheat.flagReason;
    attempt.similarityScore = antiCheat.similarityScore;
    await attempt.save();

    const updatedDaily = await DailyChallenge.findByIdAndUpdate(
      daily._id,
      { $inc: { 'stats.solvers': 1 } },
      { new: true }
    ).lean();

    const rewardRes = await awardDailySolveRewards({
      userId: req.user._id,
      attemptId: attempt._id,
      dateKey: todayKey,
      problem,
      wrongSubmissions: attempt.wrongSubmissions,
    });

    const rank = await computeAttemptRank(todayKey, attempt);

    const io = getDailyIo();
    if (io) {
      io.emit('daily:stats_update', {
        dateKey: todayKey,
        stats: updatedDaily?.stats || daily.stats,
      });
      io.emit('daily:leaderboard_update', {
        dateKey: todayKey,
        username: req.user.username,
      });
    }

    return res.status(200).json({
      mode: 'submit',
      dateKey: todayKey,
      status: execution.status,
      passed: true,
      passedCount: execution.passedCount,
      totalCount: execution.totalCount,
      runtimeMs: execution.runtimeMs,
      compileError: '',
      firstFailure: null,
      cases: execution.cases,
      attempt: {
        _id: attempt._id,
        dateKey: attempt.dateKey,
        startedAt: attempt.startedAt,
        solvedAt: attempt.solvedAt,
        solveTimeMs: attempt.solveTimeMs,
        rawDurationMs: attempt.rawDurationMs,
        wrongSubmissions: attempt.wrongSubmissions,
        language: attempt.language,
        status: attempt.status,
        reviewStatus: attempt.reviewStatus,
      },
      rank,
      totalSolvers: updatedDaily?.stats?.solvers ?? 1,
      streak: rewardRes.dailyStreak,
      xpEarned: rewardRes.xpEarned,
      newBadges: rewardRes.newBadges,
      freezeUsed: rewardRes.freezeUsed,
      freezeEarned: rewardRes.freezeEarned,
    });
  } catch (error) {
    if (error instanceof JudgeCircuitOpenError) {
      return res.status(503).json({
        message: 'Judge service is temporarily recovering. Please retry shortly.',
        circuitOpen: true,
      });
    }
    if (error instanceof JudgeBusyError) {
      return res.status(503).json({
        message: error.message || 'Judge busy, retrying',
        busy: true,
        position: error.position ?? null,
      });
    }
    logger.error({ err: error.message }, 'POST /api/daily/submit error');
    return res.status(500).json({ message: error.message || 'Submission failed' });
  }
});

/**
 * GET /api/daily/leaderboard
 * Tabs: today | yesterday | week | streaks
 */
router.get('/leaderboard', optionalAuth, async (req, res) => {
  try {
    const tab = String(req.query.tab || 'today').toLowerCase();
    const now = new Date();
    const todayKey = getISTDateKey(now);
    const yesterdayKey = addDaysToDateKey(todayKey, -1);

    if (tab === 'streaks') {
      const baseEntries = await getOrSetCache('daily:lb:streaks', 15, async () => {
        const users = await User.find({
          isBanned: { $ne: true },
          deletedAt: null,
          'dailyStreak.current': { $gt: 0 },
        })
          .sort({ 'dailyStreak.current': -1, 'dailyStreak.best': -1, totalDailySolved: -1 })
          .limit(50)
          .select('username ratings avatarId frameTier dailyStreak totalDailySolved')
          .lean();

        return users.map((u, idx) => ({
          rank: idx + 1,
          userId: String(u._id),
          username: u.username,
          avatarId: u.avatarId || 'bronze-01',
          frameTier: u.frameTier || 'bronze',
          rating: Math.max(u.ratings?.blitz ?? 1200, u.ratings?.rapid ?? 1200, u.ratings?.classic ?? 1200),
          currentStreak: u.dailyStreak?.current ?? 0,
          bestStreak: u.dailyStreak?.best ?? 0,
          totalDailySolved: u.totalDailySolved ?? 0,
        }));
      });

      const entries = baseEntries.map((e) => ({
        ...e,
        isMe: req.user ? e.userId === String(req.user._id) : false,
      }));

      let myEntry = entries.find((e) => e.isMe) || null;
      if (req.user && !myEntry) {
        const myCur = req.user.dailyStreak?.current || 0;
        const higher = myCur > 0
          ? await User.countDocuments({
              isBanned: { $ne: true },
              'dailyStreak.current': { $gt: myCur },
            })
          : await User.countDocuments({ isBanned: { $ne: true }, 'dailyStreak.current': { $gt: 0 } });
        myEntry = {
          rank: higher + 1,
          userId: String(req.user._id),
          username: req.user.username,
          avatarId: req.user.avatarId || 'bronze-01',
          frameTier: req.user.frameTier || 'bronze',
          rating: Math.max(
            req.user.ratings?.blitz ?? 1200,
            req.user.ratings?.rapid ?? 1200,
            req.user.ratings?.classic ?? 1200
          ),
          currentStreak: myCur,
          bestStreak: req.user.dailyStreak?.best ?? 0,
          totalDailySolved: req.user.totalDailySolved ?? 0,
          isMe: true,
        };
      }

      return res.status(200).json({
        tab: 'streaks',
        dateKey: todayKey,
        entries,
        myEntry,
      });
    }

    if (tab === 'week') {
      const weekKeys = getISTWeekDateKeys(todayKey);
      const baseWeek = await getOrSetCache(`daily:lb:week:${weekKeys[0]}`, 15, async () => {
        const weekAttempts = await DailyAttempt.find({
          dateKey: { $in: weekKeys },
          status: 'solved',
          excludedFromLeaderboard: { $ne: true },
          reviewStatus: { $nin: ['under review', 'voided'] },
        })
          .populate('user', 'username ratings avatarId frameTier isBanned')
          .lean();

        const byDay = new Map();
        for (const a of weekAttempts) {
          if (!a.user || a.user.isBanned) continue;
          if (!byDay.has(a.dateKey)) byDay.set(a.dateKey, []);
          byDay.get(a.dateKey).push(a);
        }

        const totalsByUser = new Map();
        for (const dayAttempts of byDay.values()) {
          const sortedDay = sortDailyLeaderboardAttempts(dayAttempts);
          sortedDay.forEach((a, idx) => {
            const rank = idx + 1;
            const pts = a.leaderboardPoints > 0 ? a.leaderboardPoints : getWeeklyPointsForRank(rank);
            const uid = String(a.user._id);
            const prev = totalsByUser.get(uid) || {
              userId: uid,
              username: a.user.username,
              avatarId: a.user.avatarId || 'bronze-01',
              frameTier: a.user.frameTier || 'bronze',
              rating: Math.max(
                a.user.ratings?.blitz ?? 1200,
                a.user.ratings?.rapid ?? 1200,
                a.user.ratings?.classic ?? 1200
              ),
              weeklyPoints: 0,
              daysSolved: 0,
              totalTimeMs: 0,
            };
            prev.weeklyPoints += pts;
            prev.daysSolved += 1;
            prev.totalTimeMs += a.solveTimeMs || 0;
            totalsByUser.set(uid, prev);
          });
        }

        return [...totalsByUser.values()]
          .sort((a, b) => {
            if (b.weeklyPoints !== a.weeklyPoints) return b.weeklyPoints - a.weeklyPoints;
            if (b.daysSolved !== a.daysSolved) return b.daysSolved - a.daysSolved;
            return a.totalTimeMs - b.totalTimeMs;
          })
          .map((row, idx) => ({
            ...row,
            rank: idx + 1,
          }));
      });

      const rankedWeek = baseWeek.map((row) => ({
        ...row,
        isMe: req.user ? row.userId === String(req.user._id) : false,
      }));

      return res.status(200).json({
        tab: 'week',
        weekKeys,
        entries: rankedWeek.slice(0, 50),
        myEntry: rankedWeek.find((r) => r.isMe) || null,
      });
    }

    // Today or Yesterday leaderboard (cached 15s with stampede protection)
    const targetDateKey = tab === 'yesterday' ? yesterdayKey : todayKey;

    const [{ challenge, baseRows }, viewerAttempt] = await Promise.all([
      getOrSetCache(`daily:lb:${targetDateKey}`, 15, async () => {
        const [ch, solvedRows] = await Promise.all([
          DailyChallenge.findOne({ dateKey: targetDateKey })
            .populate('problem', 'title slug difficulty rating points class')
            .lean(),
          DailyAttempt.find({
            dateKey: targetDateKey,
            status: 'solved',
            excludedFromLeaderboard: { $ne: true },
            reviewStatus: { $nin: ['under review', 'voided'] },
          })
            .populate('user', 'username ratings avatarId frameTier isBanned')
            .lean(),
        ]);

        const validRows = solvedRows.filter((r) => r.user && !r.user.isBanned);
        const sorted = sortDailyLeaderboardAttempts(validRows);
        const rows = sorted.map((a, idx) => ({
          rank: idx + 1,
          userId: String(a.user._id),
          username: a.user.username,
          avatarId: a.user.avatarId || 'bronze-01',
          frameTier: a.user.frameTier || 'bronze',
          rating: Math.max(
            a.user.ratings?.blitz ?? 1200,
            a.user.ratings?.rapid ?? 1200,
            a.user.ratings?.classic ?? 1200
          ),
          solveTimeMs: a.solveTimeMs,
          rawDurationMs: a.rawDurationMs,
          wrongSubmissions: a.wrongSubmissions,
          language: a.language,
          solvedAt: a.solvedAt,
        }));
        return { challenge: ch, baseRows: rows };
      }),
      req.user
        ? DailyAttempt.findOne({
            user: req.user._id,
            dateKey: targetDateKey,
          }).lean()
        : Promise.resolve(null),
    ]);

    const viewerSolved = Boolean(viewerAttempt && viewerAttempt.status === 'solved');

    const formatted = baseRows.map((row) => {
      const isMe = req.user ? row.userId === String(req.user._id) : false;
      const revealDetails = viewerSolved || isMe;
      return {
        rank: row.rank,
        userId: row.userId,
        username: row.username,
        avatarId: row.avatarId,
        frameTier: row.frameTier,
        rating: row.rating,
        solveTimeMs: row.solveTimeMs,
        rawDurationMs: revealDetails ? row.rawDurationMs : null,
        wrongSubmissions: revealDetails ? row.wrongSubmissions : null,
        language: revealDetails ? row.language : null,
        solvedAt: row.solvedAt,
        spoilerLocked: !revealDetails,
        isMe,
      };
    });

    let myEntry = formatted.find((e) => e.isMe) || null;
    if (!myEntry && viewerAttempt && viewerAttempt.status === 'solved') {
      myEntry = {
        rank: null,
        userId: String(req.user._id),
        username: req.user.username,
        avatarId: req.user.avatarId || 'bronze-01',
        frameTier: req.user.frameTier || 'bronze',
        rating: Math.max(
          req.user.ratings?.blitz ?? 1200,
          req.user.ratings?.rapid ?? 1200,
          req.user.ratings?.classic ?? 1200
        ),
        solveTimeMs: viewerAttempt.solveTimeMs,
        rawDurationMs: viewerAttempt.rawDurationMs,
        wrongSubmissions: viewerAttempt.wrongSubmissions,
        language: viewerAttempt.language,
        solvedAt: viewerAttempt.solvedAt,
        reviewStatus: viewerAttempt.reviewStatus,
        excludedFromLeaderboard: viewerAttempt.excludedFromLeaderboard,
        spoilerLocked: false,
        isMe: true,
      };
    }

    return res.status(200).json({
      tab: tab === 'yesterday' ? 'yesterday' : 'today',
      dateKey: targetDateKey,
      viewerSolved,
      challenge: challenge
        ? {
            status: challenge.status,
            stats: challenge.stats,
            problem: challenge.problem,
          }
        : null,
      totalSolvers: formatted.length,
      entries: formatted.slice(0, 50),
      myEntry,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/daily/leaderboard error');
    return res.status(500).json({ message: 'Failed to load daily leaderboard' });
  }
});

/**
 * GET /api/daily/calendar
 * Returns month or 90-day daily solve + freeze history for the user's Streak Calendar.
 */
router.get('/calendar', requireAuth, async (req, res) => {
  try {
    const todayKey = getISTDateKey();
    const startKey = addDaysToDateKey(todayKey, -90);
    const attempts = await DailyAttempt.find({
      user: req.user._id,
      dateKey: { $gte: startKey, $lte: todayKey },
    })
      .select('dateKey status solveTimeMs wrongSubmissions language')
      .sort({ dateKey: 1 })
      .lean();

    const user = await User.findById(req.user._id)
      .select('dailyStreak totalDailySolved')
      .lean();

    return res.status(200).json({
      todayKey,
      dailyStreak: user?.dailyStreak || {
        current: 0,
        best: 0,
        lastSolvedDateKey: '',
        freezes: 0,
        frozenDateKeys: [],
      },
      totalDailySolved: user?.totalDailySolved ?? 0,
      attempts,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/daily/calendar error');
    return res.status(500).json({ message: 'Failed to load daily streak calendar' });
  }
});

/**
 * GET /api/daily/notifications
 * Returns bell notifications (new challenge live, streak-at-risk after 8 PM IST, admin queue warnings).
 */
router.get('/notifications', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const todayKey = getISTDateKey(now);
    const istHour = getISTHour(now);

    const { daily } = await ensureDailyForDate(todayKey, { now });
    const problem = daily ? await Problem.findById(daily.problem).select('title difficulty rating').lean() : null;
    const todayAttempt = await DailyAttempt.findOne({ user: req.user._id, dateKey: todayKey })
      .select('status')
      .lean();
    const user = await User.findById(req.user._id)
      .select('role dailyStreak notifications')
      .lean();

    const items = [...(user?.notifications || [])];
    const seenIds = new Set(items.map((n) => n.id));

    const liveId = `daily-live-${todayKey}`;
    if (daily && !seenIds.has(liveId)) {
      items.unshift({
        id: liveId,
        type: 'daily_live',
        title: `Daily Challenge Live (${todayKey})`,
        message: problem
          ? `${problem.title} (${problem.difficulty.toUpperCase()} · ${problem.rating}) is live until 23:59 IST.`
          : 'A new IST Daily Challenge is now live!',
        dateKey: todayKey,
        read: false,
        link: '/daily',
        createdAt: daily.createdAt || now,
      });
    }

    const solvedToday = todayAttempt?.status === 'solved';
    const currentStreak = user?.dailyStreak?.current || 0;
    const riskId = `streak-risk-${todayKey}`;
    if (istHour >= 20 && !solvedToday && currentStreak > 2 && !seenIds.has(riskId)) {
      items.unshift({
        id: riskId,
        type: 'streak_at_risk',
        title: 'Daily Streak at Risk!',
        message: `Your ${currentStreak}-day streak expires at midnight IST (${getSecondsUntilISTMidnight(now)}s left). Solve today's Daily Challenge!`,
        dateKey: todayKey,
        read: false,
        link: '/daily',
        createdAt: now,
      });
    }

    const unreadCount = items.filter((n) => !n.read).length;
    return res.status(200).json({
      notifications: items.slice(0, 20),
      unreadCount,
      dailySolvedToday: solvedToday,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/daily/notifications error');
    return res.status(500).json({ message: 'Failed to load notifications' });
  }
});

router.post('/notifications/read', requireAuth, async (req, res) => {
  try {
    const todayKey = getISTDateKey();
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    for (const n of user.notifications || []) {
      n.read = true;
    }

    const existingIds = new Set((user.notifications || []).map((n) => n.id));
    for (const dynId of [`daily-live-${todayKey}`, `streak-risk-${todayKey}`]) {
      if (!existingIds.has(dynId)) {
        user.notifications.unshift({
          id: dynId,
          type: dynId.startsWith('streak') ? 'streak_at_risk' : 'daily_live',
          title: dynId.startsWith('streak') ? 'Daily Streak at Risk!' : `Daily Challenge Live (${todayKey})`,
          message: 'Acknowledged',
          dateKey: todayKey,
          read: true,
          createdAt: new Date(),
        });
      }
    }
    user.notifications = (user.notifications || []).slice(0, 30);
    await user.save();

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to mark notifications read' });
  }
});

export default router;
