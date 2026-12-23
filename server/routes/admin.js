import { Router } from 'express';
import mongoose from 'mongoose';
import AuthToken from '../models/AuthToken.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import { invalidateAuthUserCache, requireAdmin, requireAuth } from '../middleware/auth.js';
import { getAtlasStorageUsage } from '../services/db.js';
import { sendTemplatedEmail } from '../services/emailService.js';
import { logger } from '../services/logger.js';
import { getPublicSystemState, updateSystemSettings } from '../services/systemState.js';
import adminProblemsRouter from './adminProblems.js';

const router = Router();

router.use(requireAuth, requireAdmin);
router.use('/problems', adminProblemsRouter);

router.get('/matches', async (req, res) => {
  try {
    const statusFilter =
      req.query.status === 'all'
        ? { status: { $in: ['under review', 'voided', 'finished'] }, flagReason: { $ne: '' } }
        : { status: 'under review' };

    const matches = await Match.find(statusFilter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('players.user', 'username email isBanned role')
      .lean();

    const problemIds = [
      ...new Set(
        matches.flatMap((m) => (m.problems || []).map((id) => String(id)))
      ),
    ];
    const problems = await Problem.find({ _id: { $in: problemIds } })
      .select('title difficulty points')
      .lean();
    const probMap = new Map(problems.map((p) => [String(p._id), p]));

    const formatted = matches.map((m) => ({
      ...m,
      problemDetails: (m.problems || []).map((pid) => ({
        _id: pid,
        ...(probMap.get(String(pid)) || { title: 'Unknown' }),
      })),
    }));

    return res.status(200).json({ matches: formatted });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin list matches error');
    return res.status(500).json({ message: 'Failed to load flagged matches' });
  }
});

router.post('/matches/:id/clear', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid match ID' });
    }

    const match = await Match.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'finished',
          flagReason: '',
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!match) {
      return res.status(404).json({ message: 'Match not found' });
    }

    logger.info({ adminAudit: true, adminId: String(req.user._id), action: 'clear_match', matchId: id }, 'Admin cleared flagged match');
    return res.status(200).json({ match });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin clear match error');
    return res.status(500).json({ message: 'Failed to clear match' });
  }
});

router.post('/matches/:id/void', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid match ID' });
    }

    const match = await Match.findById(id);
    if (!match) {
      return res.status(404).json({ message: 'Match not found' });
    }
    if (match.status === 'voided') {
      return res.status(400).json({ message: 'Match is already voided' });
    }

    if (match.isRated && match.players[0]?.user && match.players[1]?.user) {
      for (let i = 0; i < 2; i++) {
        const p = match.players[i];
        const user = await User.findById(p.user);
        if (!user) continue;

        const delta = (p.ratingAfter ?? p.ratingBefore) - p.ratingBefore;
        const currentRating = user.ratings?.[match.timeControl] ?? 1200;
        user.ratings[match.timeControl] = Math.max(100, currentRating - delta);
        user.matchesPlayed = Math.max(0, (user.matchesPlayed ?? 1) - 1);

        if (match.winnerSlot === i) {
          user.wins = Math.max(0, user.wins - 1);
          user.winStreak = 0;
        } else if (match.winnerSlot !== null && match.winnerSlot !== undefined) {
          user.losses = Math.max(0, user.losses - 1);
        } else {
          user.draws = Math.max(0, (user.draws ?? 1) - 1);
        }

        await user.save();
        p.ratingAfter = p.ratingBefore;
      }
    }

    match.status = 'voided';
    match.resultReason = 'voided';
    match.winner = null;
    match.winnerSlot = null;
    match.reviewedBy = req.user._id;
    match.reviewedAt = new Date();
    await match.save();

    logger.info({ adminAudit: true, adminId: String(req.user._id), action: 'void_match', matchId: id }, 'Admin voided match');
    return res.status(200).json({ match });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin void match error');
    return res.status(500).json({ message: 'Failed to void match' });
  }
});

router.post('/users/:userId/ban', async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    if (String(req.user._id) === userId) {
      return res.status(400).json({ message: 'Cannot ban your own admin account' });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { isBanned: true }, $inc: { tokenVersion: 1 } },
      { new: true }
    ).select('username email role isBanned');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await invalidateAuthUserCache(userId);
    logger.info({ adminAudit: true, adminId: String(req.user._id), action: 'ban_user', targetUserId: userId }, 'Admin banned user');
    return res.status(200).json({ user });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin ban user error');
    return res.status(500).json({ message: 'Failed to ban user' });
  }
});

// ---- Reports & Feedback Inbox ----
router.get('/reports', async (req, res) => {
  try {
    const status = String(req.query.status || 'open');
    const filter = status === 'all' ? {} : { status };
    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('reporter', 'username')
      .populate('targetUser', 'username isBanned')
      .populate('targetProblem', 'title slug')
      .lean();
    return res.status(200).json({ reports });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin list reports error');
    return res.status(500).json({ message: 'Failed to load reports' });
  }
});

router.patch('/reports/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid report ID' });
    }
    const status = ['open', 'reviewing', 'resolved', 'dismissed'].includes(req.body.status)
      ? req.body.status
      : 'resolved';
    const adminNotes = typeof req.body.adminNotes === 'string' ? req.body.adminNotes.slice(0, 1000) : '';

    const ttlDays = Math.max(7, Number(process.env.REPORT_TTL_DAYS || 90));
    const expiresAt =
      status === 'resolved' || status === 'dismissed'
        ? new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000)
        : null;

    const report = await Report.findByIdAndUpdate(
      id,
      {
        $set: {
          status,
          adminNotes,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          expiresAt,
        },
      },
      { new: true }
    );
    if (!report) return res.status(404).json({ message: 'Report not found' });

    logger.info(
      { adminAudit: true, adminId: String(req.user._id), action: 'update_report', reportId: id, status },
      'Admin updated report'
    );
    return res.status(200).json({ report });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin update report error');
    return res.status(500).json({ message: 'Failed to update report' });
  }
});

// ---- Admin Email Verification & Deliverability Test ----
router.post('/users/verify', async (req, res) => {
  try {
    const identifier = String(req.body.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ message: 'Username or email is required' });
    }
    const lower = identifier.toLowerCase();
    const user = await User.findOne({
      deletedAt: null,
      $or: [{ email: lower }, { username: identifier }],
    });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.emailVerified = true;
    await user.save();
    await invalidateAuthUserCache(user._id);
    await AuthToken.deleteMany({ user: user._id, type: 'verify_email' });

    logger.info(
      {
        adminAudit: true,
        adminId: String(req.user._id),
        action: 'manual_verify_user',
        targetUserId: String(user._id),
        targetUsername: user.username,
      },
      'Admin manually verified user email'
    );

    return res.status(200).json({
      message: `Manually verified ${user.username}`,
      user: { _id: user._id, username: user.username, emailVerified: user.emailVerified },
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin manual verify user error');
    return res.status(500).json({ message: 'Failed to verify user' });
  }
});

router.post('/system/test-email', async (req, res) => {
  try {
    const to = String(req.body.to || req.user.email || '').trim().toLowerCase();
    if (!to || !to.includes('@')) {
      return res.status(400).json({ message: 'Valid recipient email address required' });
    }
    const delivery = await sendTemplatedEmail({
      to,
      subject: 'GridLok Deliverability Test Email',
      title: 'SMTP / Resend / Brevo Test Passed',
      preheader: 'Your transactional email pipeline is configured.',
      username: req.user.username,
      bodyHtml: `<p>This test email was triggered from the GridLok Admin Ops console using provider <strong>${process.env.EMAIL_PROVIDER || 'console'}</strong>.</p>`,
      ctaLabel: 'Open GridLok',
      ctaUrl: (process.env.CLIENT_URL || (process.env.DOMAIN ? `https://${process.env.DOMAIN}` : 'http://localhost:5173')).split(',')[0].trim(),
    });
    logger.info(
      { adminAudit: true, adminId: String(req.user._id), action: 'send_test_email', driver: delivery?.driver },
      'Admin sent deliverability test email'
    );
    return res.status(200).json({
      ok: true,
      driver: delivery?.driver || (process.env.EMAIL_PROVIDER || 'console'),
      message: `Test email dispatched via ${delivery?.driver || (process.env.EMAIL_PROVIDER || 'console')}.`,
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Admin send test email failed');
    return res.status(500).json({ message: `Email delivery failed: ${error.message}` });
  }
});

// ---- System Maintenance & Announcements ----
router.get('/system', async (_req, res) => {
  try {
    const [state, atlasStorage] = await Promise.all([
      getPublicSystemState(),
      getAtlasStorageUsage(),
    ]);
    return res.status(200).json({ ...state, atlasStorage });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load system status' });
  }
});

router.post('/system/maintenance', async (req, res) => {
  try {
    const enabled = Boolean(req.body.enabled);
    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 300) : '';
    const updated = await updateSystemSettings(
      {
        maintenanceMode: enabled,
        ...(message ? { maintenanceMessage: message } : {}),
      },
      req.user._id
    );
    logger.info(
      { adminAudit: true, adminId: String(req.user._id), action: 'toggle_maintenance', enabled },
      'Admin toggled maintenance mode'
    );
    return res.status(200).json(updated);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to toggle maintenance mode' });
  }
});

router.post('/system/announcement', async (req, res) => {
  try {
    const enabled = Boolean(req.body.enabled);
    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 300) : '';
    const variant = ['info', 'warning', 'danger', 'success'].includes(req.body.variant)
      ? req.body.variant
      : 'info';
    const updated = await updateSystemSettings(
      {
        announcement: { enabled, message, variant },
      },
      req.user._id
    );
    logger.info(
      { adminAudit: true, adminId: String(req.user._id), action: 'set_announcement', enabled, variant },
      'Admin updated announcement banner'
    );
    return res.status(200).json(updated);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update announcement' });
  }
});

export default router;
