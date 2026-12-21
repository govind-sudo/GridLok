import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  DAILY_DIFFICULTY_SCHEDULE,
  DAILY_LOW_QUEUE_WARNING_THRESHOLD,
  DAILY_NO_REPEAT_DAYS,
  DAILY_QUEUE_LOOKAHEAD_DAYS,
} from '../../config/daily.js';
import { addDaysToDateKey, getISTDateKey, getISTWeekday, isValidDateKey } from '../../config/istTime.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyAuditLog from '../models/DailyAuditLog.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Problem from '../models/Problem.js';
import { ensureDailyForDate, getDailyIo, pickAutoDailyProblem } from '../services/dailyService.js';
import { logger } from '../services/logger.js';

const router = Router();

router.use(requireAuth, requireAdmin);

const scheduleSchema = z.object({
  dateKey: z.string().optional(),
  problemId: z.string().min(1, 'problemId is required'),
  appendNextFree: z.boolean().optional(),
});

const updateSchema = z.object({
  problemId: z.string().min(1, 'problemId is required'),
});

const reorderSchema = z.object({
  items: z
    .array(
      z.object({
        dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        problemId: z.string().min(1),
      })
    )
    .min(1),
});

const emergencyReplaceSchema = z.object({
  problemId: z.string().min(1, 'problemId is required'),
  reason: z.string().trim().min(5, 'Emergency replacement reason (min 5 chars) is required'),
});

async function checkNoDuplicateInWindow(dateKey, problemId, excludeDateKey = null) {
  const start = addDaysToDateKey(dateKey, -DAILY_NO_REPEAT_DAYS);
  const end = addDaysToDateKey(dateKey, DAILY_NO_REPEAT_DAYS);
  const query = {
    problem: problemId,
    dateKey: { $gte: start, $lte: end },
  };
  if (excludeDateKey) {
    query.dateKey.$ne = excludeDateKey;
  }
  const conflict = await DailyChallenge.findOne(query).select('dateKey').lean();
  return conflict;
}

/**
 * GET /api/admin/daily/queue
 * Upcoming 60 days queue, empty slots highlighted, low queue warning, and audit logs.
 */
router.get('/queue', async (_req, res) => {
  try {
    const now = new Date();
    const todayKey = getISTDateKey(now);
    await ensureDailyForDate(todayKey, { now });

    const endKey = addDaysToDateKey(todayKey, DAILY_QUEUE_LOOKAHEAD_DAYS - 1);
    const docs = await DailyChallenge.find({
      dateKey: { $gte: todayKey, $lte: endKey },
    })
      .populate('problem', 'title slug difficulty rating class points status isActive')
      .populate('createdBy', 'username')
      .sort({ dateKey: 1 })
      .lean();

    const byDate = new Map(docs.map((d) => [d.dateKey, d]));
    const days = [];
    let queuedCount = 0;

    for (let i = 0; i < DAILY_QUEUE_LOOKAHEAD_DAYS; i += 1) {
      const dk = addDaysToDateKey(todayKey, i);
      const entry = byDate.get(dk);
      if (entry) {
        if (dk > todayKey) queuedCount += 1;
        const draftWarning = Boolean(
          !entry.problem ||
            entry.problem.status === 'draft' ||
            entry.problem.status === 'disabled' ||
            entry.problem.isActive === false
        );
        days.push({
          dateKey: dk,
          isToday: dk === todayKey,
          status: entry.status,
          source: entry.source,
          stats: entry.stats,
          createdBy: entry.createdBy?.username || 'System Auto',
          problem: entry.problem || null,
          draftWarning,
        });
      } else {
        days.push({
          dateKey: dk,
          isToday: dk === todayKey,
          status: 'empty',
          source: null,
          stats: null,
          createdBy: null,
          problem: null,
        });
      }
    }

    const auditLogs = await DailyAuditLog.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('performedBy', 'username')
      .populate('problemId', 'title slug')
      .lean();

    const recentAutoFill = docs.find((d) => d.dateKey === todayKey && d.source === 'auto');

    return res.status(200).json({
      todayKey,
      lookaheadDays: DAILY_QUEUE_LOOKAHEAD_DAYS,
      queuedUpcomingCount: queuedCount,
      lowQueueWarning: queuedCount < DAILY_LOW_QUEUE_WARNING_THRESHOLD,
      lowQueueThreshold: DAILY_LOW_QUEUE_WARNING_THRESHOLD,
      autoFillWarning: recentAutoFill
        ? `Queue ran empty for ${todayKey}; auto-picked "${recentAutoFill.problem?.title || 'problem'}".`
        : null,
      days,
      auditLogs,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/admin/daily/queue error');
    return res.status(500).json({ message: 'Failed to load daily queue' });
  }
});

/**
 * POST /api/admin/daily
 * Schedule a problem on a dateKey OR append to next free future date.
 */
router.post('/', validateBody(scheduleSchema), async (req, res) => {
  try {
    const todayKey = getISTDateKey();
    const { problemId, appendNextFree } = req.body;
    let targetDateKey = req.body.dateKey;

    if (!mongoose.Types.ObjectId.isValid(problemId)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const problem = await Problem.findById(problemId).select('title slug difficulty rating isActive status');
    if (!problem || problem.isActive === false || problem.status === 'draft' || problem.status === 'disabled') {
      return res.status(400).json({ message: 'Only published active problems can be scheduled' });
    }

    if (appendNextFree || !targetDateKey) {
      const existingFuture = await DailyChallenge.find({
        dateKey: { $gt: todayKey },
      })
        .select('dateKey')
        .lean();
      const taken = new Set(existingFuture.map((d) => d.dateKey));
      for (let i = 1; i <= 180; i += 1) {
        const candidate = addDaysToDateKey(todayKey, i);
        if (!taken.has(candidate)) {
          targetDateKey = candidate;
          break;
        }
      }
    }

    if (!isValidDateKey(targetDateKey)) {
      return res.status(400).json({ message: 'Valid YYYY-MM-DD dateKey is required' });
    }
    if (targetDateKey <= todayKey) {
      return res.status(400).json({
        message: 'Today and past dates are locked; schedule only future IST dates',
      });
    }

    const existing = await DailyChallenge.findOne({ dateKey: targetDateKey });
    if (existing) {
      return res.status(409).json({
        message: `Date ${targetDateKey} already has a scheduled challenge`,
      });
    }

    const duplicateConflict = await checkNoDuplicateInWindow(targetDateKey, problemId);
    if (duplicateConflict) {
      return res.status(409).json({
        message: `Problem "${problem.title}" is already scheduled within 60 days (${duplicateConflict.dateKey})`,
      });
    }

    const created = await DailyChallenge.create({
      dateKey: targetDateKey,
      problem: problem._id,
      createdBy: req.user._id,
      source: 'admin',
      status: 'scheduled',
    });

    await DailyAuditLog.create({
      action: 'schedule',
      dateKey: targetDateKey,
      problemId: problem._id,
      details: `Scheduled "${problem.title}" for ${targetDateKey}`,
      performedBy: req.user._id,
    });

    return res.status(201).json({ daily: created });
  } catch (error) {
    logger.error({ err: error.message }, 'POST /api/admin/daily error');
    return res.status(500).json({ message: 'Failed to schedule daily challenge' });
  }
});

/**
 * PUT /api/admin/daily/:dateKey
 * Edit a future scheduled challenge (locked if live or ended).
 */
router.put('/:dateKey', validateBody(updateSchema), async (req, res) => {
  try {
    const { dateKey } = req.params;
    const todayKey = getISTDateKey();
    const { problemId } = req.body;

    if (!isValidDateKey(dateKey) || dateKey <= todayKey) {
      return res.status(400).json({ message: 'Today and past challenges are locked' });
    }
    if (!mongoose.Types.ObjectId.isValid(problemId)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const existing = await DailyChallenge.findOne({ dateKey });
    if (!existing) {
      return res.status(404).json({ message: 'Scheduled challenge not found for date' });
    }
    if (existing.status === 'live' || existing.status === 'ended') {
      return res.status(400).json({ message: 'Live or ended challenge cannot be modified' });
    }

    const problem = await Problem.findById(problemId).select('title isActive status');
    if (!problem || problem.isActive === false || problem.status === 'draft' || problem.status === 'disabled') {
      return res.status(400).json({ message: 'Only published active problems can be scheduled' });
    }

    const duplicateConflict = await checkNoDuplicateInWindow(dateKey, problemId, dateKey);
    if (duplicateConflict) {
      return res.status(409).json({
        message: `Problem "${problem.title}" is already scheduled within 60 days (${duplicateConflict.dateKey})`,
      });
    }

    existing.problem = problem._id;
    existing.createdBy = req.user._id;
    existing.source = 'admin';
    await existing.save();

    await DailyAuditLog.create({
      action: 'update',
      dateKey,
      problemId: problem._id,
      details: `Updated ${dateKey} to "${problem.title}"`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ daily: existing });
  } catch (error) {
    logger.error({ err: error.message }, 'PUT /api/admin/daily/:dateKey error');
    return res.status(500).json({ message: 'Failed to update daily challenge' });
  }
});

/**
 * DELETE /api/admin/daily/:dateKey
 * Removes a future scheduled challenge.
 */
router.delete('/:dateKey', async (req, res) => {
  try {
    const { dateKey } = req.params;
    const todayKey = getISTDateKey();

    if (!isValidDateKey(dateKey) || dateKey <= todayKey) {
      return res.status(400).json({ message: 'Today and past challenges are locked' });
    }

    const existing = await DailyChallenge.findOne({ dateKey }).populate('problem', 'title');
    if (!existing) {
      return res.status(404).json({ message: 'Scheduled challenge not found' });
    }
    if (existing.status === 'live' || existing.status === 'ended') {
      return res.status(400).json({ message: 'Live or ended challenge cannot be removed' });
    }

    await DailyChallenge.deleteOne({ _id: existing._id });

    await DailyAuditLog.create({
      action: 'remove',
      dateKey,
      problemId: existing.problem?._id || existing.problem,
      details: `Removed "${existing.problem?.title || 'Unknown'}" from ${dateKey}`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    logger.error({ err: error.message }, 'DELETE /api/admin/daily/:dateKey error');
    return res.status(500).json({ message: 'Failed to remove daily challenge' });
  }
});

/**
 * POST /api/admin/daily/reorder
 * Reassigns future scheduled challenges after drag-and-drop reorder.
 */
router.post('/reorder', validateBody(reorderSchema), async (req, res) => {
  try {
    const todayKey = getISTDateKey();
    const { items } = req.body;

    for (const item of items) {
      if (item.dateKey <= todayKey) {
        return res.status(400).json({ message: 'Cannot reorder today or past dates' });
      }
      if (!mongoose.Types.ObjectId.isValid(item.problemId)) {
        return res.status(400).json({ message: 'Invalid problem ID in reorder list' });
      }
    }

    const dateKeys = items.map((i) => i.dateKey);
    const docs = await DailyChallenge.find({ dateKey: { $in: dateKeys } });
    if (docs.some((d) => d.status === 'live' || d.status === 'ended')) {
      return res.status(400).json({ message: 'Cannot reorder live or ended challenges' });
    }

    await Promise.all(
      items.map((item) =>
        DailyChallenge.updateOne(
          { dateKey: item.dateKey, status: 'scheduled' },
          {
            $set: {
              problem: item.problemId,
              createdBy: req.user._id,
              source: 'admin',
            },
          }
        )
      )
    );

    await DailyAuditLog.create({
      action: 'reorder',
      dateKey: dateKeys[0] || todayKey,
      details: `Reordered ${items.length} scheduled daily slot(s) (${dateKeys[0]} .. ${dateKeys[dateKeys.length - 1]})`,
      performedBy: req.user._id,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    logger.error({ err: error.message }, 'POST /api/admin/daily/reorder error');
    return res.status(500).json({ message: 'Failed to reorder daily schedule' });
  }
});

/**
 * POST /api/admin/daily/:dateKey/emergency-replace
 * Emergency replacement for today's live problem with required audit reason.
 * Keeps existing attempts on the replaced problem but excludes them from leaderboard.
 */
router.post('/:dateKey/emergency-replace', validateBody(emergencyReplaceSchema), async (req, res) => {
  try {
    const { dateKey } = req.params;
    const todayKey = getISTDateKey();
    const { problemId, reason } = req.body;

    if (dateKey !== todayKey) {
      return res.status(400).json({
        message: 'Emergency replacement applies only to today live challenge',
      });
    }
    if (!mongoose.Types.ObjectId.isValid(problemId)) {
      return res.status(400).json({ message: 'Invalid problem ID' });
    }

    const daily = await DailyChallenge.findOne({ dateKey: todayKey });
    if (!daily) {
      return res.status(404).json({ message: 'Today daily challenge not found' });
    }

    if (String(daily.problem) === problemId) {
      return res.status(400).json({ message: 'Select a different problem for replacement' });
    }

    const duplicateConflict = await checkNoDuplicateInWindow(todayKey, problemId, todayKey);
    if (duplicateConflict) {
      return res.status(409).json({
        message: `Problem already scheduled within 60 days (${duplicateConflict.dateKey})`,
      });
    }

    const newProblem = await Problem.findById(problemId).select('title isActive status');
    if (!newProblem || newProblem.isActive === false || newProblem.status === 'draft' || newProblem.status === 'disabled') {
      return res.status(400).json({ message: 'Replacement problem must be published and active' });
    }

    const oldProblemId = daily.problem;

    // Exclude prior attempts from leaderboard while preserving DB records
    await DailyAttempt.updateMany(
      { dateKey: todayKey, problem: oldProblemId },
      { $set: { excludedFromLeaderboard: true } }
    );

    daily.replaceHistory.push({
      oldProblem: oldProblemId,
      newProblem: newProblem._id,
      replacedBy: req.user._id,
      reason,
      replacedAt: new Date(),
    });
    daily.problem = newProblem._id;
    daily.stats = { participants: 0, solvers: 0 };
    await daily.save();

    await DailyAuditLog.create({
      action: 'emergency_replace',
      dateKey: todayKey,
      problemId: newProblem._id,
      details: `Emergency replaced today's problem with "${newProblem.title}"`,
      reason,
      performedBy: req.user._id,
    });

    const io = getDailyIo();
    if (io) {
      io.emit('daily:new_challenge', {
        dateKey: todayKey,
        problemId: String(newProblem._id),
        emergencyReplaced: true,
      });
      io.emit('daily:leaderboard_update', { dateKey: todayKey });
    }

    return res.status(200).json({ daily });
  } catch (error) {
    logger.error({ err: error.message }, 'POST /api/admin/daily/:dateKey/emergency-replace error');
    return res.status(500).json({ message: 'Emergency replace failed' });
  }
});

/**
 * Flagged Daily Attempts moderation (used inside existing /admin review page).
 */
router.get('/flagged', async (req, res) => {
  try {
    const showAll = req.query.status === 'all';
    const filter = showAll
      ? { reviewStatus: { $in: ['under review', 'cleared', 'voided'] } }
      : { reviewStatus: 'under review' };

    const attempts = await DailyAttempt.find(filter)
      .sort({ updatedAt: -1 })
      .limit(50)
      .select('+submittedCode')
      .populate('user', 'username email isBanned role')
      .populate('problem', 'title slug difficulty')
      .lean();

    return res.status(200).json({ attempts });
  } catch (error) {
    logger.error({ err: error.message }, 'GET /api/admin/daily/flagged error');
    return res.status(500).json({ message: 'Failed to load flagged daily attempts' });
  }
});

router.post('/flagged/:attemptId/clear', async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({ message: 'Invalid attempt ID' });
    }

    const attempt = await DailyAttempt.findByIdAndUpdate(
      attemptId,
      {
        $set: {
          reviewStatus: 'cleared',
          flagReason: '',
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });

    const io = getDailyIo();
    if (io) io.emit('daily:leaderboard_update', { dateKey: attempt.dateKey });

    return res.status(200).json({ attempt });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to clear flagged daily attempt' });
  }
});

router.post('/flagged/:attemptId/void', async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({ message: 'Invalid attempt ID' });
    }

    const attempt = await DailyAttempt.findByIdAndUpdate(
      attemptId,
      {
        $set: {
          reviewStatus: 'voided',
          excludedFromLeaderboard: true,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });

    const io = getDailyIo();
    if (io) io.emit('daily:leaderboard_update', { dateKey: attempt.dateKey });

    return res.status(200).json({ attempt });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to void flagged daily attempt' });
  }
});

/**
 * POST /api/admin/daily/autofill/preview
 * Previews assigning unused published problems to the next N empty days using weekday difficulty rotation.
 */
router.post('/autofill/preview', async (req, res) => {
  try {
    const count = Math.min(30, Math.max(1, Number(req.body?.count) || 7));
    const todayKey = getISTDateKey();
    const endKey = addDaysToDateKey(todayKey, DAILY_QUEUE_LOOKAHEAD_DAYS - 1);

    const existing = await DailyChallenge.find({
      dateKey: { $gte: todayKey, $lte: endKey },
    })
      .select('dateKey')
      .lean();
    const takenDates = new Set(existing.map((d) => d.dateKey));

    const emptyDates = [];
    for (let i = 1; i < DAILY_QUEUE_LOOKAHEAD_DAYS && emptyDates.length < count; i += 1) {
      const dk = addDaysToDateKey(todayKey, i);
      if (!takenDates.has(dk)) emptyDates.push(dk);
    }

    const pickedExtraIds = [];
    const assignments = [];
    const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (const dk of emptyDates) {
      const targetDiff = DAILY_DIFFICULTY_SCHEDULE[getISTWeekday(dk)] || 'medium';
      const picked = await pickAutoDailyProblem(dk, pickedExtraIds, { strictNoReuse: true });
      if (!picked) break;
      pickedExtraIds.push(picked._id);
      assignments.push({
        dateKey: dk,
        weekday: WEEKDAY_LABELS[getISTWeekday(dk)],
        targetDifficulty: targetDiff,
        problem: {
          _id: picked._id,
          title: picked.title,
          slug: picked.slug,
          difficulty: picked.difficulty,
          rating: picked.rating ?? 1200,
        },
      });
    }

    return res.status(200).json({ assignments });
  } catch (error) {
    logger.error({ err: error.message }, 'Autofill preview error');
    return res.status(500).json({ message: 'Failed to preview auto-fill' });
  }
});

/**
 * POST /api/admin/daily/autofill/confirm
 */
router.post('/autofill/confirm', async (req, res) => {
  try {
    const assignments = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
    if (assignments.length === 0) {
      return res.status(400).json({ message: 'No auto-fill assignments provided' });
    }

    const todayKey = getISTDateKey();
    const created = [];
    for (const row of assignments) {
      const { dateKey, problemId } = row || {};
      if (!isValidDateKey(dateKey) || dateKey <= todayKey) continue;
      if (!mongoose.Types.ObjectId.isValid(problemId)) continue;

      const exists = await DailyChallenge.findOne({ dateKey }).select('_id').lean();
      if (exists) continue;

      const prob = await Problem.findById(problemId).select('title status isActive').lean();
      if (!prob || prob.isActive === false || prob.status === 'draft' || prob.status === 'disabled') {
        continue;
      }

      const conflict = await checkNoDuplicateInWindow(dateKey, problemId);
      if (conflict) continue;

      const doc = await DailyChallenge.create({
        dateKey,
        problem: prob._id,
        createdBy: req.user._id,
        source: 'admin',
        status: 'scheduled',
      });
      created.push(dateKey);

      await DailyAuditLog.create({
        action: 'auto_fill',
        dateKey,
        problemId: prob._id,
        details: `Auto-filled ${dateKey} with "${prob.title}"`,
        performedBy: req.user._id,
      });
    }

    return res.status(201).json({ scheduledCount: created.length, scheduledDates: created });
  } catch (error) {
    logger.error({ err: error.message }, 'Autofill confirm error');
    return res.status(500).json({ message: 'Failed to confirm auto-fill' });
  }
});

export default router;
