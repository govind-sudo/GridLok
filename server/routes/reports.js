import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { createIpRateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import { logger } from '../services/logger.js';

const router = Router();
const reportLimiter = createIpRateLimit({ windowMs: 60000, max: 10 });

const createReportSchema = z.object({
  type: z.enum(['player', 'problem', 'feedback']),
  targetUsername: z.string().trim().max(40).optional(),
  targetProblemId: z.string().trim().optional(),
  targetMatchId: z.string().trim().max(64).optional(),
  category: z.string().trim().max(80).optional(),
  details: z.string().trim().min(5, 'Please provide at least 5 characters of detail').max(2000),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
});

router.post('/', reportLimiter, optionalAuth, validateBody(createReportSchema), async (req, res) => {
  try {
    const {
      type,
      targetUsername,
      targetProblemId,
      targetMatchId,
      category,
      details,
      contactEmail,
    } = req.body;

    if ((type === 'player' || type === 'problem') && !req.user) {
      return res.status(401).json({ message: 'Sign in required to submit player or problem reports' });
    }

    let targetUser = null;
    if (targetUsername) {
      const u = await User.findOne({ username: targetUsername, deletedAt: null })
        .select('_id')
        .lean();
      if (u) targetUser = u._id;
    }

    const targetProblem =
      targetProblemId && mongoose.Types.ObjectId.isValid(targetProblemId)
        ? targetProblemId
        : null;

    const created = await Report.create({
      type,
      reporter: req.user?._id || null,
      reporterEmail: contactEmail || req.user?.email || '',
      targetUser,
      targetProblem,
      targetMatchId: targetMatchId || '',
      category: category || type,
      details,
    });

    return res.status(201).json({
      ok: true,
      reportId: created._id,
      message: 'Submitted to the GridLok moderation team.',
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Create report error');
    return res.status(500).json({ message: 'Failed to submit report' });
  }
});

export default router;
