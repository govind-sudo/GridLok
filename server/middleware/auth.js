import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getRedisClient, isRedisReady } from '../services/redis.js';

export const AUTH_CACHE_TTL_SEC = 20;
const AUTH_CACHE_KEY_PREFIX = 'gridlok:auth:user:';
const memoryAuthCache = new Map();
const MAX_MEM_AUTH_CACHE = 2000;

export async function getCachedAuthUser(userId) {
  const uid = String(userId);
  const redis = isRedisReady() ? getRedisClient() : null;

  if (redis) {
    try {
      const raw = await redis.get(`${AUTH_CACHE_KEY_PREFIX}${uid}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // Fallback to DB lookup
    }
  } else {
    const local = memoryAuthCache.get(uid);
    if (local) {
      if (local.expiresAt > Date.now()) {
        return local.user;
      }
      memoryAuthCache.delete(uid);
    }
  }

  const user = await User.findById(uid)
    .select(
      '_id username email role isBanned deletedAt emailVerified tokenVersion totpEnabled ratings dailyStreak loginStreak preferences avatarId frameTier xp seasonBestRating totalDailySolved'
    )
    .lean();

  if (!user) return null;

  if (redis) {
    await redis
      .set(`${AUTH_CACHE_KEY_PREFIX}${uid}`, JSON.stringify(user), 'EX', AUTH_CACHE_TTL_SEC)
      .catch(() => {});
  } else {
    if (memoryAuthCache.size >= MAX_MEM_AUTH_CACHE) {
      const oldest = memoryAuthCache.keys().next().value;
      if (oldest) memoryAuthCache.delete(oldest);
    }
    memoryAuthCache.set(uid, {
      user,
      expiresAt: Date.now() + AUTH_CACHE_TTL_SEC * 1000,
    });
  }

  return user;
}

export async function invalidateAuthUserCache(userId) {
  if (!userId) return;
  const uid = String(userId);
  memoryAuthCache.delete(uid);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis.del(`${AUTH_CACHE_KEY_PREFIX}${uid}`).catch(() => {});
  }
}

export async function requireAuth(req, res, next) {
  const cookieToken = req.cookies?.gridlok_access;
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

  const token = cookieToken || bearerToken;
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await getCachedAuthUser(decoded.id);

    if (!user) {
      return res.status(401).json({ message: 'User not found or token invalid' });
    }
    if (user.deletedAt) {
      return res.status(401).json({ message: 'Account has been deleted' });
    }
    if (user.isBanned) {
      return res.status(403).json({ message: 'Account has been banned' });
    }
    if (
      typeof decoded.tv === 'number' &&
      decoded.tv !== (user.tokenVersion || 0)
    ) {
      return res.status(401).json({ message: 'Session invalidated; please log in again' });
    }

    req.authClaims = decoded;
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired' });
    }
    return res.status(401).json({ message: 'Invalid authentication token' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  const totpEnforced =
    process.env.ADMIN_TOTP_ENFORCED === 'true' || Boolean(req.user.totpEnabled);
  if (
    totpEnforced &&
    req.user.totpEnabled &&
    !req.authClaims?.totpVerified &&
    !req.originalUrl.includes('/admin/2fa')
  ) {
    return res.status(403).json({
      message: 'Admin 2FA verification required',
      requiresTotp: true,
    });
  }
  next();
}

export function requireEmailVerified(req, res, next) {
  if (process.env.REQUIRE_EMAIL_VERIFICATION === 'false') {
    return next();
  }
  if (!req.user?.emailVerified) {
    return res.status(403).json({
      message: 'Verify your email address before joining ranked queues or the daily leaderboard.',
      code: 'EMAIL_NOT_VERIFIED',
    });
  }
  return next();
}

export async function optionalAuth(req, _res, next) {
  const cookieToken = req.cookies?.gridlok_access;
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

  const token = cookieToken || bearerToken;
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await getCachedAuthUser(decoded.id);
    if (
      user &&
      !user.isBanned &&
      !user.deletedAt &&
      (typeof decoded.tv !== 'number' || decoded.tv === (user.tokenVersion || 0))
    ) {
      req.user = user;
    } else {
      req.user = null;
    }
  } catch {
    req.user = null;
  }
  next();
}
