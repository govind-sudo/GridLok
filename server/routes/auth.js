import { Router } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { DAILY_STREAK_UNLOCKS } from '../../config/daily.js';
import {
  CONQUEROR_CONFIG,
  getHighestRating,
  getRankInfo,
  getTierIndex,
  TIER_ORDER,
} from '../../config/ranks.js';
import { invalidateAuthUserCache, requireAdmin, requireAuth } from '../middleware/auth.js';
import { createIpRateLimit, createUserRateLimit } from '../middleware/rateLimit.js';
import { getCookiePolicyOptions, issueCsrfCookie } from '../middleware/security.js';
import { validateBody } from '../middleware/validate.js';
import AuthToken from '../models/AuthToken.js';
import User from '../models/User.js';
import { sendTemplatedEmail } from '../services/emailService.js';
import {
  AuthBusyError,
  getBcryptCostFromHash,
  getTargetBcryptCost,
} from '../services/bcryptPool.js';
import { logger } from '../services/logger.js';
import { validateAvatarDisplayName, validateUsernameRules } from '../services/profanity.js';
import { syncDailyLoginAndMissions } from '../services/progression.js';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpToken } from '../services/totp.js';

const router = Router();
const authIpLimiter = createIpRateLimit({ windowMs: 60000, max: 10 });
const resetIpLimiter = createIpRateLimit({ windowMs: 60000, max: 5 });
const resendUserLimiter = createUserRateLimit({ windowMs: 60000 });

const signupSchema = z.object({
  username: z.string().trim().min(3).max(20),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  acceptedLegal: z.boolean().refine((v) => v === true, {
    message: 'You must accept the Terms of Service, Privacy Policy, and Fair Play rules',
  }),
});

const loginSchema = z.object({
  email: z.string().trim().min(1).optional(),
  username: z.string().trim().min(1).optional(),
  identifier: z.string().trim().min(1).optional(),
  password: z.string().min(1, 'Email/username and password are required'),
  totpCode: z.string().trim().optional(),
});

const preferencesSchema = z.object({
  themeAccent: z.enum(['green', 'purple', 'cyan']).optional(),
  fontSize: z.number().int().min(12).max(20).optional(),
  defaultLanguage: z.enum(['javascript', 'python', 'cpp', 'java']).optional(),
  soundEnabled: z.boolean().optional(),
  avatarId: z.string().trim().min(3).max(32).optional(),
  frameTier: z
    .enum([
      'bronze',
      'silver',
      'gold',
      'platinum',
      'diamond',
      'crown',
      'ace',
      'conqueror',
      'solar-flare',
    ])
    .optional(),
});

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || `${process.env.JWT_SECRET}_refresh`;
}

function signAccessToken(userId, tokenVersion = 0, totpVerified = false) {
  return jwt.sign({ id: userId, tv: tokenVersion, totpVerified }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  });
}

function signRefreshToken(userId, tokenVersion = 0, totpVerified = false) {
  return jwt.sign(
    { id: userId, type: 'refresh', tv: tokenVersion, totpVerified, jti: crypto.randomUUID() },
    getRefreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
}

function setAuthCookies(res, accessToken, refreshToken) {
  const policy = getCookiePolicyOptions();
  const baseOpts = {
    ...policy,
    httpOnly: true,
  };

  res.cookie('gridlok_access', accessToken, {
    ...baseOpts,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('gridlok_refresh', refreshToken, {
    ...baseOpts,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  issueCsrfCookie(res);
}

function clearAuthCookies(res) {
  const policy = getCookiePolicyOptions();
  const clearOpts = {
    path: policy.path,
    ...(policy.domain ? { domain: policy.domain } : {}),
  };
  res.clearCookie('gridlok_access', clearOpts);
  res.clearCookie('gridlok_refresh', clearOpts);
  res.clearCookie('gridlok_csrf', clearOpts);
}

function isConfiguredAdminEmail(email) {
  if (!email) return false;
  const adminEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(String(email).trim().toLowerCase());
}

function clientOriginUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

async function createAndSendVerificationEmail(user, targetEmail = null, type = 'verify_email') {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AuthToken.deleteMany({ user: user._id, type, usedAt: null });
  await AuthToken.create({
    user: user._id,
    type,
    tokenHash,
    pendingEmail: targetEmail || user.email,
    expiresAt,
  });

  const url = `${clientOriginUrl()}/verify-email?token=${rawToken}`;
  await sendTemplatedEmail({
    to: targetEmail || user.email,
    subject: type === 'change_email' ? 'Confirm Your New GridLok Email' : 'Verify Your GridLok Account',
    title: type === 'change_email' ? 'Confirm Email Change' : 'Verify Your Operative Email',
    preheader: 'Activate ranked matchmaking and daily leaderboard eligibility.',
    username: user.username,
    bodyHtml:
      type === 'change_email'
        ? `<p>Confirm changing your GridLok account email to <strong>${targetEmail}</strong>. This link expires in 24 hours.</p>`
        : '<p>Verify your email address to unlock ranked 1v1 matchmaking and official Daily Challenge leaderboards. This link expires in 24 hours.</p>',
    ctaLabel: 'Verify Email',
    ctaUrl: url,
  });

  return rawToken;
}

export function formatUser(user, conquerorRank = null) {
  return {
    id: user._id,
    username: user.username,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    role: user.role,
    totpEnabled: Boolean(user.totpEnabled),
    onboardingCompleted: Boolean(user.onboardingCompleted),
    ratings: user.ratings,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws ?? 0,
    matchesPlayed: user.matchesPlayed ?? 0,
    winStreak: user.winStreak,
    avatarId: user.avatarId || 'bronze-01',
    frameTier: user.frameTier || 'bronze',
    xp: user.xp ?? 0,
    seasonId: user.seasonId || 'S1',
    seasonBestRating: user.seasonBestRating ?? getHighestRating(user.ratings),
    loginStreak: user.loginStreak || { count: 1, lastDate: '' },
    dailyStreak: user.dailyStreak || {
      current: 0,
      best: 0,
      lastSolvedDateKey: '',
      freezes: 0,
      frozenDateKeys: [],
    },
    totalDailySolved: user.totalDailySolved ?? 0,
    classStats: user.classStats || {
      striker: 0,
      scout: 0,
      mastermind: 0,
      tactician: 0,
      defender: 0,
      sniper: 0,
      hacker: 0,
    },
    badges: user.badges || [],
    dailyMissions: user.dailyMissions || { date: '', missions: [] },
    missionsClaimedTotal: user.missionsClaimedTotal ?? 0,
    conquerorRank,
    preferences: user.preferences || {
      themeAccent: 'green',
      fontSize: 14,
      defaultLanguage: 'javascript',
      soundEnabled: true,
    },
    createdAt: user.createdAt,
  };
}

async function computeConquerorRankForUser(user) {
  const best = getHighestRating(user?.ratings);
  if (best < CONQUEROR_CONFIG.minRating) return null;
  const higherCount = await User.countDocuments({
    isBanned: { $ne: true },
    deletedAt: null,
    $or: [
      { 'ratings.blitz': { $gt: best } },
      { 'ratings.rapid': { $gt: best } },
      { 'ratings.classic': { $gt: best } },
    ],
  });
  const rank = higherCount + 1;
  return rank <= CONQUEROR_CONFIG.topCount ? rank : null;
}

router.get('/csrf', (_req, res) => {
  const csrfToken = issueCsrfCookie(res);
  res.status(200).json({ csrfToken });
});

router.post('/signup', authIpLimiter, validateBody(signupSchema), async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const handleErr = validateUsernameRules(username);
    if (handleErr) {
      return res.status(400).json({ message: handleErr });
    }

    const existingEmail = await User.findOne({ email, deletedAt: null });
    if (existingEmail) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const existingUsername = await User.findOne({ username, deletedAt: null });
    if (existingUsername) {
      return res.status(409).json({ message: 'Username is already taken' });
    }

    const role = isConfiguredAdminEmail(email) ? 'admin' : 'user';
    const user = await User.create({
      username,
      email,
      password,
      role,
      emailVerified: false,
      legalAcceptedAt: new Date(),
    });

    const accessToken = signAccessToken(user._id, user.tokenVersion, role === 'admin');
    const refreshToken = signRefreshToken(user._id, user.tokenVersion, role === 'admin');
    user.refreshTokenHash = sha256(refreshToken);
    await user.save();

    setAuthCookies(res, accessToken, refreshToken);
    await createAndSendVerificationEmail(user).catch((err) => {
      logger.warn({ err: err.message }, 'Verification email dispatch failed');
    });

    return res.status(201).json({ user: formatUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      const msg =
        field === 'email' ? 'Email is already registered' : 'Username is already taken';
      return res.status(409).json({ message: msg });
    }
    logger.error({ err: error.message }, 'Signup error');
    return res.status(500).json({ message: 'Failed to create account' });
  }
});

router.post('/login', authIpLimiter, validateBody(loginSchema), async (req, res) => {
  try {
    const identifier = (
      req.body.email ||
      req.body.username ||
      req.body.identifier ||
      ''
    ).trim();
    const { password, totpCode } = req.body;

    if (!identifier) {
      return res.status(400).json({ message: 'Email/username and password are required' });
    }

    const query = identifier.includes('@')
      ? { email: identifier.toLowerCase(), deletedAt: null }
      : { username: identifier, deletedAt: null };

    const user = await User.findOne(query).select('+password +totpSecret');
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    if (user.isBanned) {
      return res.status(403).json({ message: 'Account has been banned' });
    }
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      const remMin = Math.max(1, Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000));
      return res.status(429).json({
        message: `Account temporarily locked due to failed attempts. Try again in ${remMin}m.`,
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save();
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Auto-rehash stored bcrypt hash on next login if BCRYPT_COST changed
    const currentHashCost = getBcryptCostFromHash(user.password);
    const targetCost = getTargetBcryptCost();
    if (currentHashCost !== null && currentHashCost !== targetCost) {
      user.password = password;
    }

    // Check Admin 2FA TOTP when enabled
    let totpVerified = false;
    if (user.role === 'admin' && user.totpEnabled) {
      if (!totpCode) {
        return res.status(403).json({
          requiresTotp: true,
          message: 'Enter your 6-digit admin authenticator code',
        });
      }
      if (!verifyTotpToken(user.totpSecret, totpCode)) {
        return res.status(401).json({
          requiresTotp: true,
          message: 'Invalid 2FA verification code',
        });
      }
      totpVerified = true;
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    if (user.role !== 'admin' && isConfiguredAdminEmail(user.email)) {
      user.role = 'admin';
    }

    await syncDailyLoginAndMissions(user);
    const conqRank = await computeConquerorRankForUser(user);

    const accessToken = signAccessToken(user._id, user.tokenVersion || 0, totpVerified);
    const refreshToken = signRefreshToken(user._id, user.tokenVersion || 0, totpVerified);
    user.refreshTokenHash = sha256(refreshToken);
    await user.save();

    setAuthCookies(res, accessToken, refreshToken);
    return res.status(200).json({ user: formatUser(user, conqRank) });
  } catch (error) {
    if (error instanceof AuthBusyError) {
      return res.status(503).json({ message: error.message, busy: true });
    }
    logger.error({ err: error.message }, 'Login error');
    return res.status(500).json({ message: 'Failed to sign in' });
  }
});

router.post('/verify-email', authIpLimiter, async (req, res) => {
  try {
    const rawToken = String(req.body?.token || req.query?.token || '').trim();
    if (!rawToken) {
      return res.status(400).json({ message: 'Verification token is required' });
    }

    const tokenDoc = await AuthToken.findOne({
      tokenHash: sha256(rawToken),
      type: { $in: ['verify_email', 'change_email'] },
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!tokenDoc) {
      return res.status(400).json({ message: 'Verification link is invalid or has expired' });
    }

    const user = await User.findById(tokenDoc.user);
    if (!user || user.deletedAt) {
      return res.status(404).json({ message: 'Account not found' });
    }

    if (tokenDoc.type === 'change_email' && tokenDoc.pendingEmail) {
      const taken = await User.findOne({
        email: tokenDoc.pendingEmail,
        _id: { $ne: user._id },
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (taken) {
        return res.status(409).json({ message: 'That email address is already taken' });
      }
      user.email = tokenDoc.pendingEmail;
    }

    user.emailVerified = true;
    await user.save();
    await invalidateAuthUserCache(user._id);

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    return res.status(200).json({
      ok: true,
      emailVerified: true,
      email: user.email,
      message: 'Email verified! Ranked matchmaking and Daily Leaderboard access unlocked.',
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Verify email error');
    return res.status(500).json({ message: 'Verification failed' });
  }
});

router.post('/resend-verification', requireAuth, resendUserLimiter, async (req, res) => {
  try {
    if (req.user.emailVerified) {
      return res.status(200).json({ message: 'Your email is already verified.' });
    }
    await createAndSendVerificationEmail(req.user);
    return res.status(200).json({
      ok: true,
      message: 'Verification link sent. Check your inbox.',
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Resend verification error');
    return res.status(500).json({ message: 'Failed to send verification email' });
  }
});

router.post(
  '/forgot-password',
  resetIpLimiter,
  validateBody(z.object({ email: z.string().trim().toLowerCase().email() })),
  async (req, res) => {
    const genericMsg =
      'If an active account matches that email, a password reset link has been sent (valid for 30 minutes).';
    try {
      const { email } = req.body;
      const user = await User.findOne({ email, deletedAt: null, isBanned: { $ne: true } });

      if (user) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        await AuthToken.deleteMany({ user: user._id, type: 'reset_password', usedAt: null });
        await AuthToken.create({
          user: user._id,
          type: 'reset_password',
          tokenHash: sha256(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        });

        const url = `${clientOriginUrl()}/reset-password?token=${rawToken}`;
        await sendTemplatedEmail({
          to: user.email,
          subject: 'GridLok Password Reset Request',
          title: 'Reset Your GridLok Password',
          preheader: 'Single-use link expires in 30 minutes.',
          username: user.username,
          bodyHtml:
            '<p>A password reset was requested for your GridLok account. This single-use link expires in 30 minutes and will sign out all active sessions.</p>',
          ctaLabel: 'Reset Password',
          ctaUrl: url,
        }).catch((err) => {
          logger.warn({ err: err.message }, 'Reset email send failed');
        });
      }

      return res.status(200).json({ ok: true, message: genericMsg });
    } catch (error) {
      logger.error({ err: error.message }, 'Forgot password error');
      return res.status(200).json({ ok: true, message: genericMsg });
    }
  }
);

router.post(
  '/reset-password',
  resetIpLimiter,
  validateBody(
    z.object({
      token: z.string().trim().min(10),
      password: z.string().min(6, 'Password must be at least 6 characters').max(128),
    })
  ),
  async (req, res) => {
    try {
      const { token, password } = req.body;
      const tokenDoc = await AuthToken.findOne({
        tokenHash: sha256(token),
        type: 'reset_password',
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });

      if (!tokenDoc) {
        return res.status(400).json({ message: 'Reset link is invalid or expired' });
      }

      const user = await User.findById(tokenDoc.user);
      if (!user || user.deletedAt) {
        return res.status(404).json({ message: 'Account not found' });
      }

      user.password = password;
      user.tokenVersion = (user.tokenVersion || 0) + 1; // Invalidate ALL sessions
      user.refreshTokenHash = '';
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();
      await invalidateAuthUserCache(user._id);

      tokenDoc.usedAt = new Date();
      await tokenDoc.save();
      clearAuthCookies(res);

      return res.status(200).json({
        ok: true,
        message: 'Password updated and all active sessions signed out. Please log in.',
      });
    } catch (error) {
      logger.error({ err: error.message }, 'Reset password error');
      return res.status(500).json({ message: 'Failed to reset password' });
    }
  }
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(6).max(128),
    })
  ),
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id).select('+password');
      if (!user) return res.status(404).json({ message: 'User not found' });

      const ok = await user.comparePassword(req.body.currentPassword);
      if (!ok) {
        return res.status(401).json({ message: 'Current password is incorrect' });
      }

      user.password = req.body.newPassword;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      const accessToken = signAccessToken(user._id, user.tokenVersion, Boolean(req.authClaims?.totpVerified));
      const refreshToken = signRefreshToken(user._id, user.tokenVersion, Boolean(req.authClaims?.totpVerified));
      user.refreshTokenHash = sha256(refreshToken);
      await user.save();
      await invalidateAuthUserCache(user._id);

      setAuthCookies(res, accessToken, refreshToken);
      return res.status(200).json({ ok: true, message: 'Password updated and other sessions invalidated.' });
    } catch (error) {
      logger.error({ err: error.message }, 'Change password error');
      return res.status(500).json({ message: 'Failed to change password' });
    }
  }
);

router.post(
  '/change-email',
  requireAuth,
  validateBody(
    z.object({
      newEmail: z.string().trim().toLowerCase().email('Valid email required'),
      password: z.string().min(1),
    })
  ),
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id).select('+password');
      if (!user) return res.status(404).json({ message: 'User not found' });

      const ok = await user.comparePassword(req.body.password);
      if (!ok) return res.status(401).json({ message: 'Password is incorrect' });

      const duplicate = await User.findOne({
        email: req.body.newEmail,
        _id: { $ne: user._id },
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (duplicate) {
        return res.status(409).json({ message: 'Email is already in use' });
      }

      await createAndSendVerificationEmail(user, req.body.newEmail, 'change_email');
      return res.status(200).json({
        ok: true,
        message: `Confirmation email sent to ${req.body.newEmail}. Click the link to switch and verify.`,
      });
    } catch (error) {
      logger.error({ err: error.message }, 'Change email error');
      return res.status(500).json({ message: 'Failed to initiate email change' });
    }
  }
);

router.delete('/account', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ message: 'Account not found' });

    if (req.body?.password) {
      const match = await user.comparePassword(String(req.body.password));
      if (!match) {
        return res.status(401).json({ message: 'Password confirmation failed' });
      }
    } else if (req.body?.confirm !== 'DELETE') {
      return res.status(400).json({ message: 'Provide password or type DELETE to confirm' });
    }

    const oldEmail = user.email;
    const oldUsername = user.username;
    const now = new Date();
    const anonymizeAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const shortId = String(user._id).slice(-8);

    // Soft-delete & immediate PII anonymization with 30-day hard-purge marker
    user.deletedAt = now;
    user.anonymizeAfter = anonymizeAt;
    user.username = `deleted_${shortId}`;
    user.email = `deleted_${user._id}@anonymized.gridlok.local`;
    user.googleId = null;
    user.totpSecret = '';
    user.totpEnabled = false;
    user.refreshTokenHash = '';
    user.notifications = [];
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await invalidateAuthUserCache(user._id);

    await AuthToken.deleteMany({ user: user._id });
    clearAuthCookies(res);

    await sendTemplatedEmail({
      to: oldEmail,
      subject: 'GridLok Account Deleted',
      title: 'Your GridLok Account Has Been Deleted',
      preheader: 'Your profile has been anonymized and personal data scheduled for purge.',
      username: oldUsername,
      bodyHtml:
        '<p>Your GridLok account has been deactivated and anonymized. All remaining personal traces are scheduled for permanent purge within 30 days.</p>',
    }).catch(() => {});

    return res.status(200).json({
      ok: true,
      message: 'Account deleted and anonymized. Personal data will be purged within 30 days.',
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Delete account error');
    return res.status(500).json({ message: 'Failed to delete account' });
  }
});

router.post('/refresh', authIpLimiter, async (req, res) => {
  try {
    const refreshToken = req.cookies?.gridlok_refresh;
    if (!refreshToken) {
      return res.status(401).json({ message: 'Refresh token missing' });
    }

    const decoded = jwt.verify(refreshToken, getRefreshSecret());
    if (decoded.type !== 'refresh') {
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    const user = await User.findById(decoded.id).select('+refreshTokenHash');
    if (!user || user.deletedAt) {
      return res.status(401).json({ message: 'User not found' });
    }
    if (user.isBanned) {
      return res.status(403).json({ message: 'Account has been banned' });
    }
    if (typeof decoded.tv === 'number' && decoded.tv !== (user.tokenVersion || 0)) {
      return res.status(401).json({ message: 'Session invalidated' });
    }
    if (user.refreshTokenHash && user.refreshTokenHash !== sha256(refreshToken)) {
      // Refresh token reuse detected -> revoke family
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      user.refreshTokenHash = '';
      await user.save();
      await invalidateAuthUserCache(user._id);
      clearAuthCookies(res);
      return res.status(401).json({ message: 'Refresh token rotated or reused; please log in again' });
    }

    const nextAccess = signAccessToken(
      user._id,
      user.tokenVersion || 0,
      Boolean(decoded.totpVerified)
    );
    const nextRefresh = signRefreshToken(
      user._id,
      user.tokenVersion || 0,
      Boolean(decoded.totpVerified)
    );
    user.refreshTokenHash = sha256(nextRefresh);
    await user.save();

    setAuthCookies(res, nextAccess, nextRefresh);
    return res.status(200).json({ user: formatUser(user) });
  } catch {
    return res.status(401).json({ message: 'Refresh token expired or invalid' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const token = req.cookies?.gridlok_access;
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      await User.updateOne({ _id: decoded.id }, { $set: { refreshTokenHash: '' } });
      await invalidateAuthUserCache(decoded.id);
    }
  } catch {
    // Ignore expired token on logout
  }
  clearAuthCookies(res);
  return res.status(200).json({ ok: true });
});

router.post('/logout-all', requireAuth, async (req, res) => {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $inc: { tokenVersion: 1 }, $set: { refreshTokenHash: '' } }
    );
    await invalidateAuthUserCache(req.user._id);
  } catch (err) {
    logger.warn({ err: err.message }, 'Logout-all error');
  }
  clearAuthCookies(res);
  return res.status(200).json({ ok: true, message: 'All active sessions invalidated.' });
});

router.get('/me', requireAuth, async (req, res) => {
  const userDoc = await User.findById(req.user._id).select('-password');
  if (!userDoc) return res.status(401).json({ message: 'User not found' });
  let dirtyRole = false;
  if (userDoc.role !== 'admin' && isConfiguredAdminEmail(userDoc.email)) {
    userDoc.role = 'admin';
    await userDoc.save();
    dirtyRole = true;
  }
  await syncDailyLoginAndMissions(userDoc);
  if (dirtyRole) {
    await invalidateAuthUserCache(userDoc._id);
  }
  const conqRank = await computeConquerorRankForUser(userDoc);
  issueCsrfCookie(res);
  return res.status(200).json({ user: formatUser(userDoc, conqRank) });
});

router.post(
  '/onboarding',
  requireAuth,
  validateBody(
    z.object({
      username: z.string().trim().min(3).max(20).optional(),
      avatarId: z.string().trim().min(3).max(32).optional(),
    })
  ),
  async (req, res) => {
    try {
      const userDoc = await User.findById(req.user._id).select('-password');
      if (!userDoc) return res.status(404).json({ message: 'User not found' });
      const { username, avatarId } = req.body;
      if (username && username !== userDoc.username) {
        const handleErr = validateUsernameRules(username);
        if (handleErr) return res.status(400).json({ message: handleErr });
        const taken = await User.findOne({ username, _id: { $ne: userDoc._id }, deletedAt: null })
          .select('_id')
          .lean();
        if (taken) return res.status(409).json({ message: 'Username is already taken' });
        userDoc.username = username;
      }
      if (avatarId) {
        const profErr = validateAvatarDisplayName(avatarId);
        if (profErr) return res.status(400).json({ message: profErr });
        userDoc.avatarId = avatarId;
      }
      userDoc.onboardingCompleted = true;
      await userDoc.save();
      await invalidateAuthUserCache(userDoc._id);
      const conqRank = await computeConquerorRankForUser(userDoc);
      return res.status(200).json({ user: formatUser(userDoc, conqRank) });
    } catch (error) {
      logger.error({ err: error.message }, 'Onboarding save error');
      return res.status(500).json({ message: 'Failed to save onboarding loadout' });
    }
  }
);

router.patch('/preferences', requireAuth, validateBody(preferencesSchema), async (req, res) => {
  try {
    const updates = {};
    const { avatarId, frameTier, ...prefFields } = req.body;
    for (const [k, v] of Object.entries(prefFields)) {
      updates[`preferences.${k}`] = v;
    }

    const conqRank = await computeConquerorRankForUser(req.user);
    const peakRating = Math.max(
      getHighestRating(req.user.ratings),
      req.user.seasonBestRating || 1200
    );
    const unlockedTierIdx = getRankInfo(peakRating, conqRank).tierIndex;
    const bestDailyStreak = Math.max(
      req.user.dailyStreak?.best || 0,
      req.user.dailyStreak?.current || 0
    );

    if (avatarId) {
      const profErr = validateAvatarDisplayName(avatarId);
      if (profErr) return res.status(400).json({ message: profErr });
      if (avatarId === DAILY_STREAK_UNLOCKS.avatarId) {
        if (bestDailyStreak < DAILY_STREAK_UNLOCKS.avatarRequiredStreak) {
          return res.status(403).json({
            message: `Requires a ${DAILY_STREAK_UNLOCKS.avatarRequiredStreak}-day Daily Challenge streak`,
          });
        }
        updates.avatarId = avatarId;
      } else {
        const avTier = avatarId.split('-')[0];
        if (!TIER_ORDER.includes(avTier) || getTierIndex(avTier) > unlockedTierIdx) {
          return res.status(403).json({ message: 'Avatar tier is locked for your current peak rank' });
        }
        updates.avatarId = avatarId;
      }
    }

    if (frameTier) {
      if (frameTier === DAILY_STREAK_UNLOCKS.frameId) {
        if (bestDailyStreak < DAILY_STREAK_UNLOCKS.frameRequiredStreak) {
          return res.status(403).json({
            message: `Requires a ${DAILY_STREAK_UNLOCKS.frameRequiredStreak}-day Daily Challenge streak`,
          });
        }
        updates.frameTier = frameTier;
      } else {
        if (getTierIndex(frameTier) > unlockedTierIdx) {
          return res.status(403).json({ message: 'Avatar frame tier is locked for your current peak rank' });
        }
        updates.frameTier = frameTier;
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true }
    ).select('-password');
    await invalidateAuthUserCache(req.user._id);

    return res.status(200).json({ user: formatUser(updated, conqRank) });
  } catch (error) {
    logger.error({ err: error.message }, 'Preferences update error');
    return res.status(500).json({ message: 'Failed to save preferences' });
  }
});

// Optional Google OAuth behind GOOGLE_OAUTH_ENABLED flag
router.get('/google', (_req, res) => {
  if (process.env.GOOGLE_OAUTH_ENABLED !== 'true' || !process.env.GOOGLE_CLIENT_ID) {
    return res.status(501).json({ message: 'Google OAuth is disabled in environment config' });
  }
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback',
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get('/google/callback', async (req, res) => {
  if (
    process.env.GOOGLE_OAUTH_ENABLED !== 'true' ||
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.GOOGLE_CLIENT_SECRET
  ) {
    return res.redirect(`${clientOriginUrl()}/login?oauth=disabled`);
  }
  try {
    const code = String(req.query.code || '');
    if (!code) return res.redirect(`${clientOriginUrl()}/login?oauth=failed`);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri:
          process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback',
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect(`${clientOriginUrl()}/login?oauth=failed`);
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profile?.email) {
      return res.redirect(`${clientOriginUrl()}/login?oauth=failed`);
    }

    const email = String(profile.email).toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: profile.id }, { email }], deletedAt: null });
    if (!user) {
      const baseHandle = (profile.name || email.split('@')[0] || 'operative')
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .slice(0, 14);
      const uniqueHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
      user = await User.create({
        username: uniqueHandle,
        email,
        password: crypto.randomBytes(24).toString('hex'),
        role: isConfiguredAdminEmail(email) ? 'admin' : 'user',
        emailVerified: Boolean(profile.verified_email),
        googleId: String(profile.id),
        legalAcceptedAt: new Date(),
      });
    } else if (!user.googleId) {
      user.googleId = String(profile.id);
      if (profile.verified_email) user.emailVerified = true;
      await user.save();
    }

    const accessToken = signAccessToken(user._id, user.tokenVersion || 0, false);
    const refreshToken = signRefreshToken(user._id, user.tokenVersion || 0, false);
    user.refreshTokenHash = sha256(refreshToken);
    await user.save();
    setAuthCookies(res, accessToken, refreshToken);
    return res.redirect(`${clientOriginUrl()}/lobby`);
  } catch (err) {
    logger.error({ err: err.message }, 'Google OAuth error');
    return res.redirect(`${clientOriginUrl()}/login?oauth=failed`);
  }
});

// Admin Optional TOTP 2FA setup & enable
router.post('/2fa/setup', requireAuth, requireAdmin, async (req, res) => {
  try {
    const secret = generateTotpSecret();
    await User.updateOne({ _id: req.user._id }, { $set: { totpSecret: secret } });
    const uri = buildOtpAuthUri({ secret, accountName: req.user.email });
    return res.status(200).json({ secret, otpauthUri: uri });
  } catch {
    return res.status(500).json({ message: 'Failed to generate 2FA secret' });
  }
});

router.post(
  '/2fa/enable',
  requireAuth,
  requireAdmin,
  validateBody(z.object({ code: z.string().trim().length(6) })),
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id).select('+totpSecret');
      if (!user?.totpSecret) {
        return res.status(400).json({ message: 'Run 2FA setup first' });
      }
      if (!verifyTotpToken(user.totpSecret, req.body.code)) {
        return res.status(400).json({ message: 'Invalid 6-digit TOTP code' });
      }
      user.totpEnabled = true;
      const accessToken = signAccessToken(user._id, user.tokenVersion || 0, true);
      const refreshToken = signRefreshToken(user._id, user.tokenVersion || 0, true);
      user.refreshTokenHash = sha256(refreshToken);
      await user.save();
      await invalidateAuthUserCache(user._id);
      setAuthCookies(res, accessToken, refreshToken);
      return res.status(200).json({ ok: true, totpEnabled: true });
    } catch {
      return res.status(500).json({ message: 'Failed to enable 2FA' });
    }
  }
);

router.post('/2fa/disable', requireAuth, requireAdmin, async (req, res) => {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $set: { totpEnabled: false, totpSecret: '' } }
    );
    await invalidateAuthUserCache(req.user._id);
    return res.status(200).json({ ok: true, totpEnabled: false });
  } catch {
    return res.status(500).json({ message: 'Failed to disable 2FA' });
  }
});

export default router;
