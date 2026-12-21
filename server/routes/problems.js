import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { getClassForTopics } from '../../config/progression.js';
import Problem from '../models/Problem.js';
import Submission from '../models/Submission.js';
import UserProblemStatus from '../models/UserProblemStatus.js';
import { requireAuth } from '../middleware/auth.js';
import { createUserRateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { SUPPORTED_LANGUAGES } from '../services/drivers/index.js';
import {
  evaluateCases,
  resolveRunCases,
  JudgeBusyError,
  JudgeCircuitOpenError,
  MAX_CODE_BYTES,
} from '../services/judge.js';
import { logger } from '../services/logger.js';
import { recordProblemAttempt, updateUserProblemStatus } from '../services/problemStats.js';
import { getOrSetCache } from '../services/cache.js';
import { recordSolveProgression } from '../services/progression.js';

const router = Router();
const executionRateLimit = createUserRateLimit({ windowMs: 2000 });
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const VALID_CLASSES = new Set([
  'striker',
  'scout',
  'mastermind',
  'tactician',
  'defender',
  'sniper',
  'hacker',
]);
const VALID_STATUSES = new Set(['all', 'unsolved', 'attempted', 'solved']);

const runCodeSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  code: z
    .string()
    .trim()
    .min(1, 'Code cannot be empty')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_CODE_BYTES, {
      message: 'Code exceeds 64KB limit',
    }),
  customTestCases: z
    .array(z.object({ input: z.record(z.any()) }))
    .max(10, 'Maximum 10 test cases allowed')
    .optional(),
});

const submitCodeSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  code: z
    .string()
    .trim()
    .min(1, 'Code cannot be empty')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_CODE_BYTES, {
      message: 'Code exceeds 64KB limit',
    }),
});

router.use(requireAuth);

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeProblemForClient(problem) {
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
    attempts: problem.stats?.attempts ?? 0,
    description: problem.description,
    constraints: problem.constraints,
    examples: problem.examples,
    topics: problem.topics,
    timeControls: problem.timeControls,
    functionName: problem.functionName,
    params: problem.params,
    returnType: problem.returnType,
    compareMode: problem.compareMode,
    starterCode: problem.starterCode,
    visibleTestCases,
    totalTestCases: problem.testCases?.length || 0,
  };
}

function buildSortSpec(sortKey = 'rating', order = 'asc') {
  const dir = String(order).toLowerCase() === 'desc' ? -1 : 1;
  switch (String(sortKey).toLowerCase()) {
    case 'number':
      return { number: dir, _id: 1 };
    case 'title':
      return { title: dir, number: 1 };
    case 'difficulty':
      return { points: dir, rating: dir, number: 1 };
    case 'acceptance':
      return { solveRate: dir, number: 1 };
    case 'rating':
    default:
      return { rating: dir, number: 1 };
  }
}

async function buildProblemFilter(query, userId) {
  const filter = { isActive: { $ne: false } };

  const difficulty = String(query.difficulty || '').toLowerCase().trim();
  if (difficulty && difficulty !== 'all' && VALID_DIFFICULTIES.has(difficulty)) {
    filter.difficulty = difficulty;
  }

  const cls = String(query.class || '').toLowerCase().trim();
  if (cls && cls !== 'all' && VALID_CLASSES.has(cls)) {
    filter.class = cls;
  }

  const topicsRaw = String(query.topics || '').trim();
  if (topicsRaw) {
    const topicList = topicsRaw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (topicList.length > 0) {
      filter.topics = { $in: topicList };
    }
  }

  const minR = Number(query.minRating);
  const maxR = Number(query.maxRating);
  if (Number.isFinite(minR) || Number.isFinite(maxR)) {
    const range = {};
    if (Number.isFinite(minR) && minR > 800) range.$gte = minR;
    if (Number.isFinite(maxR) && maxR < 2800) range.$lte = maxR;
    if (Object.keys(range).length > 0) {
      filter.rating = range;
    }
  }

  const q = String(query.q || '').trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { topics: rx }];
  }

  const statusFilter = String(query.status || 'all').toLowerCase().trim();
  const userStatuses = await UserProblemStatus.find({ userId })
    .select('problemId status bestRuntimeMs')
    .lean();

  const statusMap = new Map(
    userStatuses.map((s) => [String(s.problemId), { status: s.status, bestRuntimeMs: s.bestRuntimeMs }])
  );

  if (VALID_STATUSES.has(statusFilter) && statusFilter !== 'all') {
    const solvedIds = userStatuses.filter((s) => s.status === 'solved').map((s) => s.problemId);
    const attemptedIds = userStatuses.filter((s) => s.status === 'attempted').map((s) => s.problemId);
    const allTouchedIds = userStatuses.map((s) => s.problemId);

    if (statusFilter === 'solved') {
      filter._id = { $in: solvedIds };
    } else if (statusFilter === 'attempted') {
      filter._id = { $in: attemptedIds };
    } else if (statusFilter === 'unsolved') {
      if (allTouchedIds.length > 0) {
        filter._id = { $nin: allTouchedIds };
      }
    }
  }

  return { filter, statusMap };
}

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const sortKey = String(req.query.sort || 'rating');
    const order = String(req.query.order || 'asc');

    const hasUserStatusFilter = Boolean(
      req.query.status && String(req.query.status).toLowerCase() !== 'all'
    );
    const searchQuery = String(req.query.q || '').trim();
    const canCachePage = !hasUserStatusFilter && !searchQuery;

    const { filter, statusMap } = await buildProblemFilter(req.query, req.user._id);
    const sortSpec = buildSortSpec(sortKey, order);

    const summaryPromise = getOrSetCache('problems:summary', 20, async () => {
      const [docsSummary, topics] = await Promise.all([
        Problem.find({ isActive: { $ne: false } }).select('_id difficulty').lean(),
        Problem.distinct('topics', { isActive: { $ne: false } }),
      ]);
      return {
        allSummaryDocs: docsSummary,
        availableTopics: topics.sort(),
      };
    });

    const loadPage = async () => {
      const [cnt, list] = await Promise.all([
        Problem.countDocuments(filter),
        Problem.find(filter)
          .sort(sortSpec)
          .skip((page - 1) * limit)
          .limit(limit)
          .select('number title slug difficulty points class topics rating solveRate stats.attempts')
          .lean(),
      ]);
      return { total: cnt, docs: list };
    };

    const pageCacheKey = `problems:list:${sortKey}:${order}:${page}:${limit}:${req.query.difficulty || ''}:${req.query.class || ''}:${req.query.topics || ''}:${req.query.minRating || ''}:${req.query.maxRating || ''}`;

    const [{ total, docs }, { allSummaryDocs, availableTopics }] = await Promise.all([
      canCachePage ? getOrSetCache(pageCacheKey, 15, loadPage) : loadPage(),
      summaryPromise,
    ]);

    const problems = docs.map((p) => {
      const st = statusMap.get(String(p._id));
      return {
        _id: p._id,
        number: p.number ?? 1,
        title: p.title,
        slug: p.slug,
        difficulty: p.difficulty,
        points: p.points,
        class: p.class || getClassForTopics(p.topics || []).id,
        topics: p.topics || [],
        rating: p.rating ?? 1200,
        acceptance: p.solveRate ?? 0,
        attempts: p.stats?.attempts ?? 0,
        status: st?.status || 'unsolved',
        bestRuntimeMs: st?.bestRuntimeMs ?? null,
      };
    });

    const userSummary = {
      totalCount: allSummaryDocs.length,
      solvedCount: 0,
      easyTotal: 0,
      easySolved: 0,
      mediumTotal: 0,
      mediumSolved: 0,
      hardTotal: 0,
      hardSolved: 0,
      streak: req.user?.loginStreak?.count ?? 1,
    };

    for (const d of allSummaryDocs) {
      const isSolved = statusMap.get(String(d._id))?.status === 'solved';
      if (d.difficulty === 'easy') {
        userSummary.easyTotal += 1;
        if (isSolved) userSummary.easySolved += 1;
      } else if (d.difficulty === 'medium') {
        userSummary.mediumTotal += 1;
        if (isSolved) userSummary.mediumSolved += 1;
      } else if (d.difficulty === 'hard') {
        userSummary.hardTotal += 1;
        if (isSolved) userSummary.hardSolved += 1;
      }
      if (isSolved) userSummary.solvedCount += 1;
    }

    return res.status(200).json({
      problems,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      availableTopics,
      userSummary,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Problem list error');
    return res.status(500).json({ message: 'Failed to load problem set' });
  }
});

router.get('/random', async (req, res) => {
  try {
    const { filter } = await buildProblemFilter(req.query, req.user._id);
    const excludeSlug = String(req.query.exclude || '').trim().toLowerCase();

    if (excludeSlug) {
      const countOthers = await Problem.countDocuments({ ...filter, slug: { $ne: excludeSlug } });
      if (countOthers > 0) {
        filter.slug = { $ne: excludeSlug };
      }
    }

    const sampled = await Problem.aggregate([
      { $match: filter },
      { $sample: { size: 1 } },
      { $project: { referenceSolution: 0 } },
    ]);

    if (!sampled.length) {
      return res.status(404).json({ message: 'No problems match your filters' });
    }

    return res.status(200).json({
      slug: sampled[0].slug,
      problem: sanitizeProblemForClient(sampled[0]),
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Random problem error');
    return res.status(500).json({ message: 'Failed to pick random problem' });
  }
});

router.get('/practice', async (req, res) => {
  try {
    const { difficulty, exclude } = req.query;
    const filter = { isActive: { $ne: false } };

    if (difficulty && String(difficulty).toLowerCase() !== 'all') {
      const normalized = String(difficulty).toLowerCase();
      if (!VALID_DIFFICULTIES.has(normalized)) {
        return res.status(400).json({ message: 'Invalid difficulty filter' });
      }
      filter.difficulty = normalized;
    }

    if (exclude && mongoose.Types.ObjectId.isValid(String(exclude))) {
      const excludeId = new mongoose.Types.ObjectId(String(exclude));
      const othersCount = await Problem.countDocuments({
        ...filter,
        _id: { $ne: excludeId },
      });
      if (othersCount > 0) {
        filter._id = { $ne: excludeId };
      }
    }

    const sampled = await Problem.aggregate([
      { $match: filter },
      { $sample: { size: 1 } },
      { $project: { referenceSolution: 0 } },
    ]);

    if (!sampled.length) {
      return res.status(404).json({ message: 'No problems found for that filter' });
    }

    return res.status(200).json({
      problem: sanitizeProblemForClient(sampled[0]),
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Fetch practice problem error');
    return res.status(500).json({ message: 'Failed to load practice problem' });
  }
});

router.get('/:id/submissions', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const submissions = await Submission.find({
      userId: req.user._id,
      problemId: id,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('language code status passedCount totalCount runtimeMs createdAt');

    return res.status(200).json({ submissions });
  } catch (error) {
    logger.error({ err: error.message }, 'Fetch submissions error');
    return res.status(500).json({ message: 'Failed to load submissions' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const problem = await Problem.findOne({ slug, isActive: { $ne: false } })
      .select('-referenceSolution')
      .lean();

    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    const userStatusDoc = await UserProblemStatus.findOne({
      userId: req.user._id,
      problemId: problem._id,
    })
      .select('status bestRuntimeMs attempts')
      .lean();

    // Compute Prev / Next slugs matching current list filter & sort
    const { filter } = await buildProblemFilter(req.query, req.user._id);
    const sortSpec = buildSortSpec(req.query.sort, req.query.order);
    let orderedSlugs = await Problem.find(filter).sort(sortSpec).select('slug').lean();
    let idx = orderedSlugs.findIndex((p) => p.slug === problem.slug);

    if (idx === -1) {
      orderedSlugs = await Problem.find({ isActive: { $ne: false } })
        .sort(sortSpec)
        .select('slug')
        .lean();
      idx = orderedSlugs.findIndex((p) => p.slug === problem.slug);
    }

    const neighbors = {
      prevSlug: idx > 0 ? orderedSlugs[idx - 1].slug : null,
      nextSlug: idx >= 0 && idx < orderedSlugs.length - 1 ? orderedSlugs[idx + 1].slug : null,
      position: idx >= 0 ? idx + 1 : null,
      total: orderedSlugs.length,
    };

    return res.status(200).json({
      problem: sanitizeProblemForClient(problem),
      userStatus: {
        status: userStatusDoc?.status || 'unsolved',
        bestRuntimeMs: userStatusDoc?.bestRuntimeMs ?? null,
        attempts: userStatusDoc?.attempts ?? 0,
      },
      neighbors,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Fetch problem by slug error');
    return res.status(500).json({ message: 'Failed to load problem' });
  }
});

router.post(
  '/:id/run',
  executionRateLimit,
  validateBody(runCodeSchema),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { language, code, customTestCases } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid problem ID' });
      }

      const problem = await Problem.findById(id);
      if (!problem) {
        return res.status(404).json({ message: 'Problem not found' });
      }

      const casesToRun = resolveRunCases(problem, customTestCases);
      const execution = await evaluateCases(problem, code, language, casesToRun, {
        userId: req.user._id,
        source: 'practice',
      });

      return res.status(200).json({
        mode: 'run',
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
      logger.error({ err: error.message }, 'Run code error');
      return res.status(500).json({ message: error.message || 'Code execution failed' });
    }
  }
);

router.post(
  '/:id/submit',
  executionRateLimit,
  validateBody(submitCodeSchema),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { language, code } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid problem ID' });
      }

      const problem = await Problem.findById(id);
      if (!problem) {
        return res.status(404).json({ message: 'Problem not found' });
      }

      const allCases = problem.testCases.map((tc) => ({
        input: tc.input,
        expected: tc.expected,
        isHidden: Boolean(tc.isHidden),
        hasExpected: true,
      }));

      const execution = await evaluateCases(problem, code, language, allCases, {
        userId: req.user._id,
        source: 'practice',
      });

      const submission = await Submission.create({
        userId: req.user._id,
        problemId: problem._id,
        language,
        code,
        status: execution.status,
        passedCount: execution.passedCount,
        totalCount: execution.totalCount,
        runtimeMs: execution.runtimeMs,
      });

      await recordProblemAttempt({
        problemId: problem._id,
        passed: execution.passed,
        solveTimeMs: execution.runtimeMs,
      });

      await updateUserProblemStatus({
        userId: req.user._id,
        problemId: problem._id,
        passed: execution.passed,
        runtimeMs: execution.runtimeMs,
      });

      let progression = { xpEarned: 0, newBadges: [] };
      if (execution.passed) {
        progression = await recordSolveProgression({
          userId: req.user._id,
          problem,
          isMatch: false,
          solveTimeMs: execution.runtimeMs,
        });
      }

      const rawFailure = execution.cases.find((c) => !c.passed) || null;
      const firstFailure = rawFailure
        ? rawFailure.isHidden
          ? { index: rawFailure.index, isHidden: true, status: rawFailure.status }
          : rawFailure
        : null;

      return res.status(200).json({
        mode: 'submit',
        status: execution.status,
        passed: execution.passed,
        passedCount: execution.passedCount,
        totalCount: execution.totalCount,
        runtimeMs: execution.runtimeMs,
        compileError: execution.compileError,
        firstFailure,
        cases: execution.cases,
        xpEarned: progression.xpEarned,
        newBadges: progression.newBadges,
        submission: {
          _id: submission._id,
          language: submission.language,
          code: submission.code,
          status: submission.status,
          passedCount: submission.passedCount,
          totalCount: submission.totalCount,
          runtimeMs: submission.runtimeMs,
          createdAt: submission.createdAt,
        },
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
      logger.error({ err: error.message }, 'Submit code error');
      return res.status(500).json({ message: error.message || 'Code submission failed' });
    }
  }
);

export default router;
