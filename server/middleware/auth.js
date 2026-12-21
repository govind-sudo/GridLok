import jwt from 'jsonwebtoken';
import User from '../models/User.js';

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
    const user = await User.findById(decoded.id).select('-password');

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
    const user = await User.findById(decoded.id).select('-password');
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
