import { Router } from 'express';
import mongoose from 'mongoose';
import Match from '../models/Match.js';
import { requireAuth } from '../middleware/auth.js';
import {
  buildViewerMatchState,
  getActiveMatchForUser,
} from '../services/matchManager.js';

const router = Router();

router.use(requireAuth);

router.get('/active', async (req, res) => {
  try {
    const match = await getActiveMatchForUser(req.user._id);
    if (!match) {
      return res.status(200).json({ match: null });
    }
    const state = await buildViewerMatchState(match, req.user._id);
    return res.status(200).json({ match: state });
  } catch (error) {
    console.error('Active match error:', error);
    return res.status(500).json({ message: 'Failed to check active match' });
  }
});

router.get('/me/history', async (req, res) => {
  try {
    const userId = String(req.user._id);
    const matches = await Match.find({
      'players.user': req.user._id,
      status: { $in: ['finished', 'under review', 'voided'] },
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const history = matches.map((m) => {
      const mySlot = m.players.findIndex(
        (p) => p.user && String(p.user) === userId
      );
      const oppSlot = mySlot === 0 ? 1 : 0;
      const me = m.players[mySlot];
      const opp = m.players[oppSlot];

      let outcome = 'draw';
      if (m.winnerSlot !== null && m.winnerSlot !== undefined) {
        outcome = m.winnerSlot === mySlot ? 'victory' : 'defeat';
      }

      return {
        _id: m._id,
        timeControl: m.timeControl,
        isRated: m.isRated,
        resultReason: m.resultReason,
        outcome,
        opponent: {
          username: opp?.username || 'Opponent',
          isBot: Boolean(opp?.isBot),
        },
        myScore: me?.score ?? 0,
        opponentScore: opp?.score ?? 0,
        ratingBefore: me?.ratingBefore ?? 1200,
        ratingAfter: me?.ratingAfter ?? 1200,
        ratingDelta: (me?.ratingAfter ?? 1200) - (me?.ratingBefore ?? 1200),
        createdAt: m.createdAt,
        startedAt: m.startedAt,
        endsAt: m.endsAt,
      };
    });

    return res.status(200).json({ history });
  } catch (error) {
    console.error('Match history error:', error);
    return res.status(500).json({ message: 'Failed to load match history' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid match ID' });
    }

    const match = await Match.findById(id);
    if (!match) {
      return res.status(404).json({ message: 'Match not found' });
    }

    const userId = String(req.user._id);
    const isParticipant = match.players.some(
      (p) => p.user && String(p.user) === userId
    );
    if (!isParticipant) {
      return res.status(403).json({ message: 'Forbidden: not a match participant' });
    }

    const state = await buildViewerMatchState(match, req.user._id);
    return res.status(200).json({ match: state });
  } catch (error) {
    console.error('Fetch match error:', error);
    return res.status(500).json({ message: 'Failed to load match' });
  }
});

export default router;
