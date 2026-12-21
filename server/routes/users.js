import { Router } from 'express';
import { CONQUEROR_CONFIG, getHighestRating, getRankInfo } from '../../config/ranks.js';
import { requireAuth } from '../middleware/auth.js';
import Match from '../models/Match.js';
import User from '../models/User.js';
import { logger } from '../services/logger.js';
import { claimDailyMission } from '../services/progression.js';

const router = Router();

router.post('/missions/:missionId/claim', requireAuth, async (req, res) => {
  try {
    const { user, xpEarned, newBadges } = await claimDailyMission({
      userId: req.user._id,
      missionId: req.params.missionId,
    });
    return res.status(200).json({
      xpEarned,
      newBadges,
      xp: user.xp,
      dailyMissions: user.dailyMissions,
      badges: user.badges,
      missionsClaimedTotal: user.missionsClaimedTotal,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error.message || 'Failed to claim mission reward',
    });
  }
});

router.get('/:username', async (req, res) => {
  try {
    const username = String(req.params.username || '').trim();
    if (!username) {
      return res.status(400).json({ message: 'Username is required' });
    }

    const user = await User.findOne({ username })
      .select(
        'username ratings wins losses draws winStreak matchesPlayed avatarId frameTier xp seasonId seasonBestRating loginStreak dailyStreak totalDailySolved classStats badges createdAt isBanned'
      )
      .lean();

    if (!user || user.isBanned) {
      return res.status(404).json({ message: 'Player not found' });
    }

    const best = getHighestRating(user.ratings);
    let conquerorRank = null;
    if (best >= CONQUEROR_CONFIG.minRating) {
      const higherCount = await User.countDocuments({
        isBanned: { $ne: true },
        $or: [
          { 'ratings.blitz': { $gt: best } },
          { 'ratings.rapid': { $gt: best } },
          { 'ratings.classic': { $gt: best } },
        ],
      });
      if (higherCount + 1 <= CONQUEROR_CONFIG.topCount) {
        conquerorRank = higherCount + 1;
      }
    }

    const matches = await Match.find({
      'players.user': user._id,
      status: { $in: ['finished', 'under review'] },
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    const userIdStr = String(user._id);
    const ratingHistory = {
      blitz: [{ date: user.createdAt, rating: 1200 }],
      rapid: [{ date: user.createdAt, rating: 1200 }],
      classic: [{ date: user.createdAt, rating: 1200 }],
    };

    const recentMatches = [];

    for (const m of matches) {
      const mySlot = m.players.findIndex(
        (p) => p.user && String(p.user) === userIdStr
      );
      const oppSlot = mySlot === 0 ? 1 : 0;
      const me = m.players[mySlot];
      const opp = m.players[oppSlot];

      if (m.isRated && ratingHistory[m.timeControl]) {
        ratingHistory[m.timeControl].push({
          date: m.createdAt,
          rating: me?.ratingAfter ?? 1200,
        });
      }

      let outcome = 'draw';
      if (m.winnerSlot !== null && m.winnerSlot !== undefined) {
        outcome = m.winnerSlot === mySlot ? 'victory' : 'defeat';
      }

      recentMatches.push({
        _id: m._id,
        timeControl: m.timeControl,
        isRated: m.isRated,
        outcome,
        opponent: {
          username: opp?.username || 'Opponent',
          isBot: Boolean(opp?.isBot),
          avatarId: opp?.avatarId || 'bronze-01',
          frameTier: opp?.frameTier || 'bronze',
        },
        myScore: me?.score ?? 0,
        opponentScore: opp?.score ?? 0,
        ratingBefore: me?.ratingBefore ?? 1200,
        ratingAfter: me?.ratingAfter ?? 1200,
        ratingDelta: (me?.ratingAfter ?? 1200) - (me?.ratingBefore ?? 1200),
        createdAt: m.createdAt,
      });
    }

    recentMatches.reverse();

    const wins = user.wins ?? 0;
    const losses = user.losses ?? 0;
    const draws = user.draws ?? 0;
    const total = wins + losses + draws;

    return res.status(200).json({
      profile: {
        username: user.username,
        avatarId: user.avatarId || 'bronze-01',
        frameTier: user.frameTier || 'bronze',
        xp: user.xp ?? 0,
        seasonId: user.seasonId || 'S1',
        seasonBestRating: user.seasonBestRating ?? best,
        loginStreak: user.loginStreak || { count: 1 },
        dailyStreak: user.dailyStreak || { current: 0, best: 0, freezes: 0 },
        totalDailySolved: user.totalDailySolved ?? 0,
        classStats: user.classStats || {},
        badges: user.badges || [],
        conquerorRank,
        ratings: user.ratings,
        tiers: {
          blitz: getRankInfo(user.ratings?.blitz ?? 1200, conquerorRank).label,
          rapid: getRankInfo(user.ratings?.rapid ?? 1200, conquerorRank).label,
          classic: getRankInfo(user.ratings?.classic ?? 1200, conquerorRank).label,
        },
        wins,
        losses,
        draws,
        winStreak: user.winStreak ?? 0,
        winRate: total > 0 ? `${Math.round((wins / total) * 100)}%` : '0%',
        createdAt: user.createdAt,
      },
      ratingHistory,
      recentMatches: recentMatches.slice(0, 20),
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Public profile error');
    return res.status(500).json({ message: 'Failed to load public profile' });
  }
});

export default router;
