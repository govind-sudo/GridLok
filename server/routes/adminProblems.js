import { Router } from 'express';
import mongoose from 'mongoose';
import { DAILY_NO_REPEAT_DAYS } from '../../config/daily.js';
import { addDaysToDateKey, getISTDateKey, isValidDateKey } from '../../config/istTime.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import DailyAuditLog from '../models/DailyAuditLog.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Problem from '../models/Problem.js';
import ProblemAuditLog from '../models/ProblemAuditLog.js';
import { generateAllStarterCodes } from '../services/drivers/index.js';
import { JudgeBusyError } from '../services/judge.js';
import { logger } from '../services/logger.js';
import { invalidateProblemCache } from '../services/matchManager.js';
import {
  buildProblemDiff,
  checkProblemUsage,
  computeQualityWarnings,
  computeSelfTestSignatureHash,
  getNextFreeDailyDateKey,
  isProblemEditLockedByDaily,
  normalizeAndValidateProblemPayload,
  runProblemSelfTest,
  slugifyTitle,
} from '../services/problemAdminService.js';

const router = Router();
router.use(requireAuth, requireAdmin);

function effectiveProblemStatus(p) {
  if (p.status === 'draft') return 'draft';
  if (p.status === 'disabled' || p.isActive === false) return 'disabled';
  return 'published';
}

function buildSnapshot(problem) {
  return {
    title: problem.title,
    slug: problem.slug,
    difficulty: problem.difficulty,
    points: problem.points,
    class: problem.class,
    rating: problem.rating,
    topics: problem.topics,
    description: problem.description,
    inputFormat: problem.inputFormat || '',
    outputFormat: problem.outputFormat || '',
    constraints: problem.constraints || [],
    examples: problem.examples || [],
    functionName: problem.functionName,
    params: problem.params || [],
    returnType: problem.returnType,
    compareMode: problem.compareMode || 'exact',
    timeControls: problem.timeControls || ['rapid'],
    starterCode: problem.starterCode,
    testCases: problem.testCases || [],
    referenceLanguage: problem.referenceLanguage || 'python',
    referenceSolution: problem.referenceSolution || '',
    bruteForceLanguage: problem.bruteForceLanguage || 'python',
    bruteForceSolution: problem.bruteForceSolution || '',
    expectedComplexity: problem.expectedComplexity || '',
  };
}

async function nextProblemNumber() {
  const top = await Problem.findOne().sort({ number: -1 }).select('number').lean();
  return (top?.number || 0) + 1;
}

/**
 * GET /api/admin/problems
 * Filterable list including drafts, published, and disabled problems.
 */
router.get('/', async (req, res) => {
  try {
    const { difficulty, cls, topic, status, search } = req.query;
    const filter = {};

    if (difficulty && ['easy', 'medium', 'hard'].includes(String(difficulty))) {
      filter.difficulty = String(difficulty);
    }
    if (cls && String(cls).trim()) {
      filter.class = String(cls).trim();
    }
    if (topic && String(topic).trim()) {
      filter.topics = String(topic).trim().toLowerCase();
    }

    if (status === 'draft') {
      filter.status = 'draft';
    } else if (status === 'disabled') {
      filter.$or = [{ status: 'disabled' }, { isActive: false, status: { $ne: 'draft' } }];
    } else if (status === 'published' || status === 'active') {
      filter.isActive = { $ne: false };
      filter.status = { $nin: ['draft', 'disabled'] };
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      const searchCond = [
        { title: { $regex: q, $options: 'i' } },
        { slug: { $regex: q, $options: 'i' } },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const docs = await Problem.aggregate([
      { $match: filter },
      { $sort: { status: 1, number: 1, updatedAt: -1 } },
      {
        $project: {
          number: 1,
          title: 1,
          slug: 1,
          difficulty: 1,
          points: 1,
          class: 1,
          rating: 1,
          topics: 1,
          timeControls: 1,
          expectedComplexity: 1,
          status: 1,
          isActive: 1,
          solveRate: 1,
          medianSolveTimeMs: 1,
          selfTestPassedAt: 1,
          selfTestSignatureHash: 1,
          revisionsCount: { $size: { $ifNull: ['$revisions', []] } },
          testCaseCount: { $size: { $ifNull: ['$testCases', []] } },
          hiddenCount: {
            $size: {
              $filter: {
                input: { $ifNull: ['$testCases', []] },
                as: 'tc',
                cond: { $eq: ['$$tc.isHidden', true] },
              },
            },
          },
          updatedAt: 1,
        },
      },
    ]);

    const problems = docs.map((p) => {
      const st = effectiveProblemStatus(p);
      return {
        _id: p._id,
        number: p.number ?? 0,
        title: p.title,
        slug: p.slug,
        difficulty: p.difficulty,
        points: p.points,
        class: p.class,
        rating: p.rating ?? 1200,
        topics: p.topics || [],
        timeControls: p.timeControls || [],
        expectedComplexity: p.expectedComplexity || '',
        status: st,
        isActive: st === 'published',
        solveRate: p.solveRate ?? 0,
        medianSolveTimeMs: p.medianSolveTimeMs ?? 0,
        testCaseCount: p.testCaseCount || 0,
        hiddenCount: p.hiddenCount || 0,
        selfTestPassed: Boolean(p.selfTestPassedAt && p.selfTestSignatureHash),
        revisionsCount: p.revisionsCount || 0,
        updatedAt: p.updatedAt,
      };
    });

    return res.status(200).json({ problems });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin list problems error');
    return res.status(500).json({ message: 'Failed to load problems' });
  }
});

/**
 * GET /api/admin/problems/export
 */
router.get('/export', async (_req, res) => {
  try {
    const docs = await Problem.find()
      .select('+referenceSolution +bruteForceSolution')
      .sort({ number: 1 })
      .lean();

    const exported = docs.map((p) => ({
      title: p.title,
      slug: p.slug,
      difficulty: p.difficulty,
      rating: p.rating ?? 1200,
      class: p.class,
      topics: p.topics || [],
      timeControls: p.timeControls || ['rapid'],
      description: p.description,
      inputFormat: p.inputFormat || '',
      outputFormat: p.outputFormat || '',
      constraints: p.constraints || [],
      examples: p.examples || [],
      functionName: p.functionName,
      params: p.params || [],
      returnType: p.returnType,
      compareMode: p.compareMode || 'exact',
      expectedComplexity: p.expectedComplexity || '',
      referenceLanguage: p.referenceLanguage || 'python',
      referenceSolution: p.referenceSolution || '',
      bruteForceLanguage: p.bruteForceLanguage || 'python',
      bruteForceSolution: p.bruteForceSolution || '',
      testCases: p.testCases || [],
      status: effectiveProblemStatus(p),
    }));

    return res.status(200).json({ problems: exported });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin export problems error');
    return res.status(500).json({ message: 'Failed to export problems' });
  }
});

/**
 * GET /api/admin/problems/audit-logs
 */
router.get('/audit-logs', async (_req, res) => {
  try {
    const logs = await ProblemAuditLog.find()
      .sort({ createdAt: -1 })
      .limit(80)
      .populate('performedBy', 'username')
      .lean();
    return res.status(200).json({ logs });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load problem audit logs' });
  }
});

/**
 * POST /api/admin/problems/preview-starter
 */
router.post('/preview-starter', (req, res) => {
  try {
    const { functionName, params, returnType } = req.body || {};
    if (!functionName || !Array.isArray(params) || params.length === 0 || !returnType) {
      return res.status(400).json({ message: 'Valid functionName, params, and returnType required' });
    }
    const starterCode = generateAllStarterCodes({ functionName, params, returnType });
    return res.status(200).json({ starterCode });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Could not generate starter code' });
  }
});

/**
 * POST /api/admin/problems/warnings
 */
router.post('/warnings', async (req, res) => {
  try {
    const { errors, normalized } = normalizeAndValidateProblemPayload(req.body || {}, {
      requirePublishReady: Boolean(req.body?.requirePublishReady),
    });
    const allExisting = await Problem.find().select('title description').lean();
    const warnings = computeQualityWarnings(normalized, allExisting, req.body?._id || null);
    return res.status(200).json({
      validationErrors: errors,
      warnings,
      starterCode: normalized.starterCode,
      points: normalized.points,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to evaluate warnings' });
  }
});

/**
 * POST /api/admin/problems/draft
 */
router.post('/draft', async (req, res) => {
  try {
    const { errors, normalized } = normalizeAndValidateProblemPayload(req.body || {}, {
      requirePublishReady: false,
    });
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0], errors });
    }

    const existingSlug = await Problem.findOne({ slug: normalized.slug }).select('_id').lean();
    if (existingSlug) {
      return res.status(409).json({ message: `Slug "${normalized.slug}" already exists` });
    }

    const num = await nextProblemNumber();
    const created = await Problem.create({
      ...normalized,
      number: num,
      status: 'draft',
      isActive: false,
      selfTestPassedAt: null,
      selfTestSignatureHash: '',
    });

    await ProblemAuditLog.create({
      action: 'create_draft',
      problemId: created._id,
      slug: created.slug,
      title: created.title,
      details: `Created draft problem "${created.title}" (${created.difficulty})`,
      performedBy: req.user._id,
    });

    return res.status(201).json({ problem: created });
  } catch (error) {
    logger.error({ err: error.message }, 'Create draft problem error');
    return res.status(500).json({ message: error.message || 'Failed to save draft' });
  }
});

/**
 * POST /api/admin/problems/bulk-action
 */
router.post('/bulk-action', async (req, res) => {
  try {
    const { action, ids } = req.body || {};
    if (!['publish', 'disable', 'delete_drafts'].includes(action) || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'Invalid bulk action or ids' });
    }

    const results = [];
    for (const id of ids) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        results.push({ id, ok: false, message: 'Invalid ID' });
        continue;
      }
      const p = await Problem.findById(id).select('+referenceSolution +bruteForceSolution');
      if (!p) {
        results.push({ id, ok: false, message: 'Not found' });
        continue;
      }

      if (action === 'delete_drafts') {
        const usage = await checkProblemUsage(p._id);
        if (effectiveProblemStatus(p) !== 'draft' || usage.totalUsage > 0) {
          results.push({ id, title: p.title, ok: false, message: 'Used or published; disable instead' });
          continue;
        }
        await Problem.deleteOne({ _id: p._id });
        await ProblemAuditLog.create({
          action: 'delete_draft',
          problemId: p._id,
          slug: p.slug,
          title: p.title,
          details: `Bulk deleted unused draft "${p.title}"`,
          performedBy: req.user._id,
        });
        results.push({ id, title: p.title, ok: true });
      } else if (action === 'disable') {
        const usage = await checkProblemUsage(p._id);
        if (usage.futureScheduledDates.length > 0) {
          results.push({
            id,
            title: p.title,
            ok: false,
            message: `Scheduled on future daily dates (${usage.futureScheduledDates.join(', ')}); choose replacement via individual Disable`,
          });
          continue;
        }
        p.status = 'disabled';
        p.isActive = false;
        await p.save();
        invalidateProblemCache();
        await ProblemAuditLog.create({
          action: 'disable',
          problemId: p._id,
          slug: p.slug,
          title: p.title,
          details: `Bulk disabled "${p.title}"`,
          performedBy: req.user._id,
        });
        results.push({ id, title: p.title, ok: true });
      } else if (action === 'publish') {
        const { errors } = normalizeAndValidateProblemPayload(p.toObject(), { requirePublishReady: true });
        if (errors.length > 0) {
          results.push({ id, title: p.title, ok: false, message: errors[0] });
          continue;
        }
        const curHash = computeSelfTestSignatureHash(p);
        if (!p.selfTestPassedAt || p.selfTestSignatureHash !== curHash) {
          results.push({ id, title: p.title, ok: false, message: 'Self-test required before publishing' });
          continue;
        }
        p.status = 'published';
        p.isActive = true;
        p.revisions.push({
          version: (p.revisions?.length || 0) + 1,
          snapshot: buildSnapshot(p),
          publishedBy: req.user._id,
          publishedAt: new Date(),
          note: 'Bulk publish',
        });
        await p.save();
        invalidateProblemCache();
        await ProblemAuditLog.create({
          action: 'publish',
          problemId: p._id,
          slug: p.slug,
          title: p.title,
          details: `Bulk published "${p.title}"`,
          performedBy: req.user._id,
        });
        results.push({ id, title: p.title, ok: true });
      }
    }

    return res.status(200).json({ results });
  } catch (error) {
    logger.error({ err: error.message }, 'Bulk problem action error');
    return res.status(500).json({ message: 'Bulk action failed' });
  }
});

/**
 * POST /api/admin/problems/bulk-import/preview
 * Validates uploaded JSON array + checks existing slugs + dailyDate conflicts & diffs.
 */
router.post('/bulk-import/preview', async (req, res) => {
  try {
    const { rows } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'Expected a non-empty JSON array of problems' });
    }
    if (rows.length > 100) {
      return res.status(400).json({ message: 'Maximum 100 problems per import batch' });
    }

    const todayKey = getISTDateKey();
    const incomingSlugs = [
      ...new Set(
        rows
          .map((r) => slugifyTitle(r?.slug || r?.title || ''))
          .filter(Boolean)
      ),
    ];

    const [existingList, matchingDocs, scheduledDocs] = await Promise.all([
      Problem.find().select('title description slug').lean(),
      Problem.find({ slug: { $in: incomingSlugs } })
        .select('+referenceSolution +bruteForceSolution')
        .lean(),
      DailyChallenge.find({ dateKey: { $gte: todayKey } })
        .populate('problem', 'title slug')
        .lean(),
    ]);
    const bySlug = new Map(matchingDocs.map((p) => [p.slug, p]));
    const scheduledByDate = new Map(scheduledDocs.map((d) => [d.dateKey, d]));

    const seenSlugsInBatch = new Set();
    const seenDatesInBatch = new Set();
    const previewRows = [];

    for (let i = 0; i < rows.length; i += 1) {
      const raw = rows[i] || {};
      const { errors, normalized } = normalizeAndValidateProblemPayload(raw, {
        requirePublishReady: true,
      });
      const rowErrors = [...errors];

      if (seenSlugsInBatch.has(normalized.slug)) {
        rowErrors.push(`Duplicate slug "${normalized.slug}" in upload`);
      }
      seenSlugsInBatch.add(normalized.slug);

      let dailyDate = raw.dailyDate ? String(raw.dailyDate).trim() : '';
      if (dailyDate) {
        if (!isValidDateKey(dailyDate)) {
          rowErrors.push(`Invalid dailyDate "${dailyDate}" (expected YYYY-MM-DD)`);
        } else if (dailyDate <= todayKey) {
          rowErrors.push(`dailyDate "${dailyDate}" must be after today (${todayKey} IST)`);
        } else if (seenDatesInBatch.has(dailyDate)) {
          rowErrors.push(`Duplicate dailyDate "${dailyDate}" in upload`);
        } else if (scheduledByDate.has(dailyDate)) {
          const conflict = scheduledByDate.get(dailyDate);
          rowErrors.push(`dailyDate "${dailyDate}" is already taken by "${conflict.problem?.title}"`);
        }
        seenDatesInBatch.add(dailyDate);
      }

      const existingDoc = bySlug.get(normalized.slug) || null;
      const warnings = computeQualityWarnings(normalized, existingList, existingDoc?._id || null);
      const diff = existingDoc ? await buildProblemDiff(existingDoc, normalized) : null;

      previewRows.push({
        rowIndex: i,
        slug: normalized.slug,
        title: normalized.title || '(untitled)',
        difficulty: normalized.difficulty || 'unknown',
        rating: normalized.rating,
        dailyDate: dailyDate || null,
        valid: rowErrors.length === 0,
        errors: rowErrors,
        warnings,
        existsInDb: Boolean(existingDoc),
        existingId: existingDoc ? String(existingDoc._id) : null,
        diff,
        normalized,
      });
    }

    return res.status(200).json({ rows: previewRows });
  } catch (error) {
    logger.error({ err: error.message }, 'Bulk import preview error');
    return res.status(500).json({ message: 'Failed to preview bulk import' });
  }
});

/**
 * POST /api/admin/problems/bulk-import/upsert
 * Upserts a validated problem as a draft (ready for queued self-test + publish).
 */
router.post('/bulk-import/upsert', async (req, res) => {
  try {
    const raw = req.body?.problem || req.body || {};
    const { errors, normalized } = normalizeAndValidateProblemPayload(raw, {
      requirePublishReady: true,
    });
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0], errors });
    }

    let doc = await Problem.findOne({ slug: normalized.slug });
    let isUpdate = false;

    if (doc) {
      const lockCheck = await isProblemEditLockedByDaily(doc._id);
      if (lockCheck.locked) {
        return res.status(400).json({ message: lockCheck.message });
      }
      isUpdate = true;
      Object.assign(doc, normalized, {
        selfTestPassedAt: null,
        selfTestSignatureHash: '',
      });
      await doc.save();
    } else {
      const num = await nextProblemNumber();
      doc = await Problem.create({
        ...normalized,
        number: num,
        status: 'draft',
        isActive: false,
      });
    }

    await ProblemAuditLog.create({
      action: 'bulk_import',
      problemId: doc._id,
      slug: doc.slug,
      title: doc.title,
      details: `${isUpdate ? 'Upserted' : 'Imported'} "${doc.title}" via bulk JSON import`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ problem: doc });
  } catch (error) {
    logger.error({ err: error.message }, 'Bulk import upsert error');
    return res.status(500).json({ message: error.message || 'Bulk upsert failed' });
  }
});

/**
 * GET /api/admin/problems/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id)
      .select('+referenceSolution +bruteForceSolution')
      .populate('revisions.publishedBy', 'username')
      .lean();
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    const [dailyLock, usage, allExisting] = await Promise.all([
      isProblemEditLockedByDaily(problem._id),
      checkProblemUsage(problem._id),
      Problem.find({ _id: { $ne: problem._id } }).select('title description').lean(),
    ]);

    const curHash = computeSelfTestSignatureHash(problem);
    const warnings = computeQualityWarnings(problem, allExisting, problem._id);
    const status = effectiveProblemStatus(problem);

    return res.status(200).json({
      problem: {
        ...problem,
        status,
        selfTestPassed: Boolean(problem.selfTestPassedAt && problem.selfTestSignatureHash === curHash),
      },
      dailyLock,
      usage,
      warnings,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin get problem error');
    return res.status(500).json({ message: 'Failed to load problem' });
  }
});

/**
 * PUT /api/admin/problems/:id
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id).select('+referenceSolution +bruteForceSolution');
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    const currentStatus = effectiveProblemStatus(problem);
    const { errors, normalized } = normalizeAndValidateProblemPayload(req.body || {}, {
      requirePublishReady: currentStatus === 'published',
    });
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0], errors });
    }

    // Check slug uniqueness
    const duplicateSlug = await Problem.findOne({
      slug: normalized.slug,
      _id: { $ne: problem._id },
    })
      .select('_id')
      .lean();
    if (duplicateSlug) {
      return res.status(409).json({ message: `Slug "${normalized.slug}" is already used` });
    }

    // Block editing test cases / signature on live or ended daily problem
    const lockCheck = await isProblemEditLockedByDaily(problem._id);
    if (lockCheck.locked) {
      const sigOrCasesChanged =
        JSON.stringify(problem.testCases || []) !== JSON.stringify(normalized.testCases) ||
        problem.functionName !== normalized.functionName ||
        JSON.stringify(problem.params || []) !== JSON.stringify(normalized.params) ||
        problem.returnType !== normalized.returnType ||
        problem.compareMode !== normalized.compareMode;
      if (sigOrCasesChanged) {
        return res.status(400).json({ message: lockCheck.message });
      }
    }

    const prevHash = computeSelfTestSignatureHash(problem);
    const nextHash = computeSelfTestSignatureHash(normalized);

    Object.assign(problem, normalized);
    if (prevHash !== nextHash) {
      problem.selfTestPassedAt = null;
      problem.selfTestSignatureHash = '';
    }

    await problem.save();
    invalidateProblemCache();

    await ProblemAuditLog.create({
      action: currentStatus === 'draft' ? 'update_draft' : 'edit_published',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Updated ${currentStatus} problem "${problem.title}"`,
      performedBy: req.user._id,
    });

    const usage = await checkProblemUsage(problem._id);
    return res.status(200).json({
      problem,
      submissionWarning:
        currentStatus === 'published' && (usage.submissionCount > 0 || usage.dailyAttemptCount > 0)
          ? `Note: this problem has ${usage.submissionCount + usage.dailyAttemptCount} existing player submissions.`
          : null,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin update problem error');
    return res.status(500).json({ message: error.message || 'Failed to update problem' });
  }
});

/**
 * POST /api/admin/problems/:id/self-test
 */
router.post('/:id/self-test', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id).select('+referenceSolution +bruteForceSolution');
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }
    if (!problem.referenceSolution?.trim()) {
      return res.status(400).json({ message: 'Reference solution is required to run self-test' });
    }

    const result = await runProblemSelfTest(problem);
    if (result.passed) {
      problem.selfTestPassedAt = new Date();
      problem.selfTestSignatureHash = computeSelfTestSignatureHash(problem);
      await problem.save();
    } else {
      problem.selfTestPassedAt = null;
      problem.selfTestSignatureHash = '';
      await problem.save();
    }

    await ProblemAuditLog.create({
      action: 'self_test',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Self-test ${result.passed ? 'PASSED' : 'FAILED'} (${result.passedCount}/${result.totalCount}${
        result.fuzz ? `, fuzz ${result.fuzz.passed ? 'OK' : 'MISMATCH'}` : ''
      })`,
      performedBy: req.user._id,
    });

    return res.status(200).json({
      slug: problem.slug,
      ...result,
      firstFailure: (result.cases || []).find((c) => c.hasExpected && c.status !== 'passed') || null,
    });
  } catch (error) {
    if (error instanceof JudgeBusyError) {
      return res.status(503).json({ message: 'judge busy, retrying', busy: true });
    }
    logger.error({ err: error.message }, 'Admin self-test error');
    return res.status(500).json({ message: error.message || 'Self-test failed' });
  }
});

/**
 * POST /api/admin/problems/:id/publish
 * Atomic Publish (+ optional Daily Challenge scheduling with Swap/Next Free/Cancel).
 */
router.post('/:id/publish', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id).select('+referenceSolution +bruteForceSolution');
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    // 1. Validate publish readiness on server
    const { errors } = normalizeAndValidateProblemPayload(problem.toObject(), {
      requirePublishReady: true,
    });
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0], errors });
    }

    // 2. Verify or run self-test BEFORE any publish or schedule mutation (atomic!)
    const curHash = computeSelfTestSignatureHash(problem);
    let selfTestResult = null;
    if (!problem.selfTestPassedAt || problem.selfTestSignatureHash !== curHash) {
      selfTestResult = await runProblemSelfTest(problem);
      if (!selfTestResult.passed) {
        problem.selfTestPassedAt = null;
        problem.selfTestSignatureHash = '';
        await problem.save();
        return res.status(400).json({
          message: 'Self-test must pass before publishing. Nothing was published or scheduled.',
          selfTest: selfTestResult,
        });
      }
      problem.selfTestPassedAt = new Date();
      problem.selfTestSignatureHash = curHash;
    }

    // 3. Validate daily scheduling BEFORE publishing so Publish + Schedule stays atomic
    const rawScheduleDate = req.body?.scheduleDateKey ? String(req.body.scheduleDateKey).trim() : '';
    const conflictStrategy = req.body?.conflictStrategy || null; // 'cancel' | 'next_free' | 'swap'
    let finalScheduleDateKey = rawScheduleDate;
    let swappedDailyDoc = null;
    let swappedNewDateKey = null;

    if (rawScheduleDate) {
      const todayKey = getISTDateKey();
      if (!isValidDateKey(rawScheduleDate) || rawScheduleDate < todayKey) {
        return res.status(400).json({
          message: 'Schedule date must be today or a future IST date (YYYY-MM-DD)',
        });
      }

      if (conflictStrategy === 'cancel') {
        return res.status(400).json({
          message: 'Publish + Schedule cancelled; problem remains draft.',
        });
      }

      const existingAtDate = await DailyChallenge.findOne({ dateKey: rawScheduleDate })
        .populate('problem', 'title')
        .lean();

      if (existingAtDate) {
        const nextFree = await getNextFreeDailyDateKey(1);
        if (!conflictStrategy) {
          return res.status(409).json({
            conflict: true,
            dateKey: rawScheduleDate,
            isLiveConflict: existingAtDate.status === 'live' || rawScheduleDate === todayKey,
            existingProblemTitle: existingAtDate.problem?.title || 'Existing Problem',
            nextFreeDateKey: nextFree,
            message: `Date ${rawScheduleDate} is already taken by "${existingAtDate.problem?.title || 'another problem'}".`,
          });
        }

        if (conflictStrategy === 'next_free') {
          if (!nextFree) {
            return res.status(400).json({ message: 'No free future date found within 365 days' });
          }
          finalScheduleDateKey = nextFree;
        } else if (conflictStrategy === 'swap') {
          if (existingAtDate.status !== 'scheduled' || rawScheduleDate === todayKey) {
            return res.status(400).json({
              message: 'Cannot swap a live challenge directly; choose Next Free Date or Cancel',
            });
          }
          swappedNewDateKey = nextFree;
          swappedDailyDoc = existingAtDate;
        }
      }

      // Check 60-day no-duplicate window against other dates
      const winStart = addDaysToDateKey(finalScheduleDateKey, -DAILY_NO_REPEAT_DAYS);
      const winEnd = addDaysToDateKey(finalScheduleDateKey, DAILY_NO_REPEAT_DAYS);
      const dupDaily = await DailyChallenge.findOne({
        problem: problem._id,
        dateKey: { $gte: winStart, $lte: winEnd, $ne: finalScheduleDateKey },
      })
        .select('dateKey')
        .lean();
      if (dupDaily) {
        return res.status(409).json({
          message: `This problem is already scheduled within 60 days (${dupDaily.dateKey})`,
        });
      }
    }

    // 4. Commit publish & schedule atomically
    problem.status = 'published';
    problem.isActive = true;
    const nextVersion = (problem.revisions?.length || 0) + 1;
    problem.revisions.push({
      version: nextVersion,
      snapshot: buildSnapshot(problem),
      publishedBy: req.user._id,
      publishedAt: new Date(),
      note: finalScheduleDateKey
        ? `Published v${nextVersion} & scheduled for ${finalScheduleDateKey}`
        : `Published v${nextVersion}`,
    });
    await problem.save();
    invalidateProblemCache();

    let scheduledDaily = null;
    if (finalScheduleDateKey) {
      if (swappedDailyDoc && swappedNewDateKey) {
        await DailyChallenge.create({
          dateKey: swappedNewDateKey,
          problem: swappedDailyDoc.problem._id || swappedDailyDoc.problem,
          createdBy: req.user._id,
          source: 'admin',
          status: 'scheduled',
        });
        await DailyChallenge.updateOne(
          { _id: swappedDailyDoc._id },
          { $set: { problem: problem._id, createdBy: req.user._id, source: 'admin' } }
        );
        scheduledDaily = await DailyChallenge.findById(swappedDailyDoc._id).lean();
      } else {
        scheduledDaily = await DailyChallenge.create({
          dateKey: finalScheduleDateKey,
          problem: problem._id,
          createdBy: req.user._id,
          source: finalScheduleDateKey === getISTDateKey() ? 'admin' : 'admin',
          status: finalScheduleDateKey === getISTDateKey() ? 'live' : 'scheduled',
        });
      }

      await DailyAuditLog.create({
        action: 'schedule',
        dateKey: finalScheduleDateKey,
        problemId: problem._id,
        details: `Scheduled newly published "${problem.title}" for ${finalScheduleDateKey}${
          swappedNewDateKey ? ` (swapped previous problem to ${swappedNewDateKey})` : ''
        }`,
        performedBy: req.user._id,
      });
    }

    await ProblemAuditLog.create({
      action: finalScheduleDateKey ? 'publish_and_schedule' : 'publish',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: finalScheduleDateKey
        ? `Published v${nextVersion} and scheduled for ${finalScheduleDateKey}`
        : `Published v${nextVersion}`,
      performedBy: req.user._id,
    });

    return res.status(200).json({
      problem,
      scheduledDaily,
      scheduledDateKey: finalScheduleDateKey || null,
      selfTest: selfTestResult,
    });
  } catch (error) {
    if (error instanceof JudgeBusyError) {
      return res.status(503).json({ message: 'judge busy, retrying', busy: true });
    }
    logger.error({ err: error.message }, 'Admin publish problem error');
    return res.status(500).json({ message: error.message || 'Publish failed' });
  }
});

/**
 * POST /api/admin/problems/:id/disable
 * Disables a problem; requires choosing replacementProblemId if scheduled for future Daily dates.
 */
router.post('/:id/disable', async (req, res) => {
  try {
    const { id } = req.params;
    const replacementProblemId = req.body?.replacementProblemId || '';
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id);
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    const todayKey = getISTDateKey();
    const futureChallenges = await DailyChallenge.find({
      problem: problem._id,
      status: 'scheduled',
      dateKey: { $gt: todayKey },
    });

    if (futureChallenges.length > 0) {
      if (!replacementProblemId || !mongoose.Types.ObjectId.isValid(replacementProblemId)) {
        return res.status(409).json({
          requiresReplacement: true,
          scheduledDates: futureChallenges.map((c) => c.dateKey),
          message: `Problem is scheduled on upcoming daily dates (${futureChallenges
            .map((c) => c.dateKey)
            .join(', ')}). Select a replacement published problem first.`,
        });
      }
      if (String(replacementProblemId) === String(problem._id)) {
        return res.status(400).json({ message: 'Replacement must be a different problem' });
      }

      const replacement = await Problem.findById(replacementProblemId).select('title status isActive').lean();
      if (!replacement || effectiveProblemStatus(replacement) !== 'published') {
        return res.status(400).json({ message: 'Replacement must be a published active problem' });
      }

      for (const fc of futureChallenges) {
        fc.problem = replacement._id;
        fc.createdBy = req.user._id;
        await fc.save();
        await DailyAuditLog.create({
          action: 'update',
          dateKey: fc.dateKey,
          problemId: replacement._id,
          details: `Replaced disabled problem "${problem.title}" with "${replacement.title}"`,
          reason: 'Problem disabled',
          performedBy: req.user._id,
        });
      }
    }

    problem.status = 'disabled';
    problem.isActive = false;
    await problem.save();
    invalidateProblemCache();

    await ProblemAuditLog.create({
      action: 'disable',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Disabled "${problem.title}"`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ problem });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin disable problem error');
    return res.status(500).json({ message: 'Failed to disable problem' });
  }
});

/**
 * POST /api/admin/problems/:id/enable
 */
router.post('/:id/enable', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }
    const problem = await Problem.findById(id);
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    if (problem.status === 'draft') {
      return res.status(400).json({ message: 'Draft problems must be self-tested and published first' });
    }

    problem.status = 'published';
    problem.isActive = true;
    await problem.save();
    invalidateProblemCache();

    await ProblemAuditLog.create({
      action: 'enable',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Re-enabled "${problem.title}"`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ problem });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to enable problem' });
  }
});

/**
 * PATCH /api/admin/problems/:id/toggle (backwards compatible toggle)
 */
router.patch('/:id/toggle', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }
    const problem = await Problem.findById(id);
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    if (problem.status === 'draft') {
      return res.status(400).json({ message: 'Drafts cannot be toggled; publish after self-test' });
    }

    const currentlyActive = effectiveProblemStatus(problem) === 'published';
    if (currentlyActive) {
      const usage = await checkProblemUsage(problem._id);
      if (usage.futureScheduledDates.length > 0) {
        return res.status(409).json({
          requiresReplacement: true,
          scheduledDates: usage.futureScheduledDates,
          message: 'Scheduled for future Daily Challenge; use Disable with a replacement problem.',
        });
      }
      problem.status = 'disabled';
      problem.isActive = false;
    } else {
      problem.status = 'published';
      problem.isActive = true;
    }
    await problem.save();
    invalidateProblemCache();

    return res.status(200).json({
      problem: {
        _id: problem._id,
        title: problem.title,
        slug: problem.slug,
        status: problem.status,
        isActive: problem.isActive,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to toggle problem' });
  }
});

/**
 * POST /api/admin/problems/:id/rollback/:version
 */
router.post('/:id/rollback/:version', async (req, res) => {
  try {
    const { id, version } = req.params;
    const vNum = Number(version);
    if (!mongoose.Types.ObjectId.isValid(id) || !Number.isInteger(vNum)) {
      return res.status(400).json({ message: 'Invalid problem ID or revision version' });
    }

    const problem = await Problem.findById(id).select('+referenceSolution +bruteForceSolution');
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    const lockCheck = await isProblemEditLockedByDaily(problem._id);
    if (lockCheck.locked) {
      return res.status(400).json({ message: lockCheck.message });
    }

    const rev = (problem.revisions || []).find((r) => r.version === vNum);
    if (!rev || !rev.snapshot) {
      return res.status(404).json({ message: `Revision v${vNum} not found` });
    }

    Object.assign(problem, rev.snapshot);
    problem.selfTestPassedAt = new Date();
    problem.selfTestSignatureHash = computeSelfTestSignatureHash(problem);

    const nextVer = (problem.revisions?.length || 0) + 1;
    problem.revisions.push({
      version: nextVer,
      snapshot: rev.snapshot,
      publishedBy: req.user._id,
      publishedAt: new Date(),
      note: `Rolled back to v${vNum}`,
    });

    await problem.save();
    invalidateProblemCache();

    await ProblemAuditLog.create({
      action: 'rollback',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Rolled back "${problem.title}" to revision v${vNum} (saved as v${nextVer})`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ problem });
  } catch (error) {
    logger.error({ err: error.message }, 'Rollback error');
    return res.status(500).json({ message: 'Failed to rollback problem' });
  }
});

/**
 * DELETE /api/admin/problems/:id
 * Never hard-deletes used or published problems; unused drafts only.
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(id);
    if (!problem) return res.status(404).json({ message: 'Problem not found' });

    const usage = await checkProblemUsage(problem._id);
    if (effectiveProblemStatus(problem) !== 'draft' || usage.totalUsage > 0) {
      return res.status(400).json({
        message: 'Cannot hard-delete a published problem or one used in matches/daily/submissions. Disable instead.',
      });
    }

    await Problem.deleteOne({ _id: problem._id });

    await ProblemAuditLog.create({
      action: 'delete_draft',
      problemId: problem._id,
      slug: problem.slug,
      title: problem.title,
      details: `Deleted unused draft "${problem.title}"`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete draft' });
  }
});

export default router;
