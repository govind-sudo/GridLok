import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getRankInfo } from '../../config/ranks.js';
import User from '../models/User.js';
import { getOrSetCache } from '../services/cache.js';

const router = Router();
const VALID_CONTROLS = new Set(['blitz', 'rapid', 'classic']);

function readOptionalUserId(req) {
  const token =
    req.cookies?.gridlok_access ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '');
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.id || null;
  } catch {
    return null;
  }
}

router.get('/', async (req, res) => {
  try {
    const tc = String(req.query.timeControl || 'rapid').toLowerCase();
    const tierFilter = String(req.query.tier || '').toLowerCase();
    if (!VALID_CONTROLS.has(tc)) {
      return res.status(400).json({ message: 'Invalid timeControl' });
    }

    const ratingField = `ratings.${tc}`;
    const fullLeaders = await getOrSetCache(`leaderboard:${tc}`, 20, async () => {
      const users = await User.find({ isBanned: { $ne: true }, deletedAt: null })
        .sort({ [ratingField]: -1, wins: -1, createdAt: 1 })
        .limit(100)
        .select('username ratings wins losses draws winStreak avatarId frameTier xp')
        .lean();

      return users.map((u, idx) => {
        const rank = idx + 1;
        const rating = u.ratings?.[tc] ?? 1200;
        const wins = u.wins ?? 0;
        const losses = u.losses ?? 0;
        const draws = u.draws ?? 0;
        const total = wins + losses + draws;
        const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
        const rankInfo = getRankInfo(rating, rank);

        return {
          rank,
          _id: u._id,
          username: u.username,
          avatarId: u.avatarId || 'bronze-01',
          frameTier: u.frameTier || 'bronze',
          xp: u.xp ?? 0,
          rating,
          tier: rankInfo.label,
          tierId: rankInfo.tierId,
          conquerorRank: rankInfo.leaderboardRank,
          wins,
          losses,
          draws,
          winStreak: u.winStreak ?? 0,
          winRate: `${winRate}%`,
        };
      });
    });

    const filtered = tierFilter
      ? fullLeaders.filter((row) => row.tierId === tierFilter)
      : fullLeaders.slice(0, 50);

    let myRank = null;
    const viewerId = readOptionalUserId(req);
    if (viewerId) {
      myRank = fullLeaders.find((row) => String(row._id) === String(viewerId)) || null;
      if (!myRank) {
        const me = await User.findById(viewerId)
          .select('username ratings wins losses draws winStreak avatarId frameTier xp')
          .lean();
        if (me) {
          const rating = me.ratings?.[tc] ?? 1200;
          const higher = await User.countDocuments({
            isBanned: { $ne: true },
            [ratingField]: { $gt: rating },
          });
          const rank = higher + 1;
          const total = (me.wins ?? 0) + (me.losses ?? 0) + (me.draws ?? 0);
          const rankInfo = getRankInfo(rating, rank);
          myRank = {
            rank,
            _id: me._id,
            username: me.username,
            avatarId: me.avatarId || 'bronze-01',
            frameTier: me.frameTier || 'bronze',
            xp: me.xp ?? 0,
            rating,
            tier: rankInfo.label,
            tierId: rankInfo.tierId,
            conquerorRank: rankInfo.leaderboardRank,
            wins: me.wins ?? 0,
            losses: me.losses ?? 0,
            draws: me.draws ?? 0,
            winStreak: me.winStreak ?? 0,
            winRate: `${total > 0 ? Math.round(((me.wins ?? 0) / total) * 100) : 0}%`,
          };
        }
      }
    }

    return res.status(200).json({ timeControl: tc, leaders: filtered, myRank });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return res.status(500).json({ message: 'Failed to load leaderboard' });
  }
});

export default router;
