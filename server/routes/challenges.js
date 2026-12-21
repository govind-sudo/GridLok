import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import Challenge from '../models/Challenge.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { logger } from '../services/logger.js';

const router = Router();

const createChallengeSchema = z.object({
  timeControl: z.enum(['blitz', 'rapid', 'classic']).default('rapid'),
});

router.use(requireAuth);

router.post('/', validateBody(createChallengeSchema), async (req, res) => {
  try {
    const code = crypto.randomBytes(4).toString('hex');
    const challenge = await Challenge.create({
      code,
      creator: req.user._id,
      timeControl: req.body.timeControl,
      isRated: false,
      ratedVotes: { creator: false, opponent: false },
    });

    return res.status(201).json({
      challenge: {
        code: challenge.code,
        timeControl: challenge.timeControl,
        isRated: challenge.isRated,
        status: challenge.status,
      },
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Create challenge error');
    return res.status(500).json({ message: 'Failed to create friend challenge' });
  }
});

router.get('/:code', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    const challenge = await Challenge.findOne({ code })
      .populate('creator', 'username ratings')
      .populate('opponent', 'username ratings')
      .lean();

    if (!challenge || challenge.status === 'cancelled') {
      return res.status(404).json({ message: 'Challenge not found or expired' });
    }

    return res.status(200).json({ challenge });
  } catch (error) {
    logger.error({ err: error.message }, 'Get challenge error');
    return res.status(500).json({ message: 'Failed to load challenge' });
  }
});

export default router;
