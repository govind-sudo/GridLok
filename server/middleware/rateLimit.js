import { getRedisClient, isRedisReady } from '../services/redis.js';

const lastRequestByUser = new Map();
const ipHits = new Map();

export function createUserRateLimit({ windowMs = 2000 } = {}) {
  return async (req, res, next) => {
    const userId = req.user?._id?.toString() || req.ip;

    if (isRedisReady()) {
      try {
        const redis = getRedisClient();
        const key = `gridlok:rl:user:${userId}`;
        const setOk = await redis.set(key, '1', 'PX', windowMs, 'NX');
        if (!setOk) {
          const ttl = Math.max(100, await redis.pttl(key));
          return res.status(429).json({
            message: `Rate limit exceeded. Please wait ${Math.ceil(ttl / 1000)}s before running code again.`,
            retryAfterMs: ttl,
          });
        }
        return next();
      } catch {
        // Fallback to local map on transient Redis error
      }
    }

    const now = Date.now();
    const lastTime = lastRequestByUser.get(userId) || 0;
    const elapsed = now - lastTime;

    if (elapsed < windowMs) {
      const retryAfterMs = windowMs - elapsed;
      return res.status(429).json({
        message: `Rate limit exceeded. Please wait ${Math.ceil(retryAfterMs / 1000)}s before running code again.`,
        retryAfterMs,
      });
    }

    lastRequestByUser.set(userId, now);
    return next();
  };
}

export function createIpRateLimit({
  windowMs = 60000,
  max = 10,
  message = 'Too many requests from this IP. Please try again in a minute.',
} = {}) {
  return async (req, res, next) => {
    const scope = req.baseUrl || req.path || 'global';
    const key = `gridlok:rl:ip:${scope}:${req.ip}`;

    if (isRedisReady()) {
      try {
        const redis = getRedisClient();
        const count = await redis.incr(key);
        if (count === 1) {
          await redis.pexpire(key, windowMs);
        }
        if (count > max) {
          return res.status(429).json({ message });
        }
        return next();
      } catch {
        // Fallback to local map
      }
    }

    const now = Date.now();
    const recent = (ipHits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      return res.status(429).json({ message });
    }

    recent.push(now);
    ipHits.set(key, recent);
    return next();
  };
}
