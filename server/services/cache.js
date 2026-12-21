import { logger } from './logger.js';
import { getRedisClient, isRedisReady } from './redis.js';

const memoryCache = new Map();
const inFlight = new Map();
const MAX_MEM_ENTRIES = 250;

export async function getCachedValue(key) {
  const redis = getRedisClient();
  if (redis && isRedisReady()) {
    try {
      const raw = await redis.get(`gridlok:cache:${key}`);
      if (raw !== null) {
        return JSON.parse(raw);
      }
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis cache get failed');
    }
  }

  const local = memoryCache.get(key);
  if (local) {
    if (local.expiresAt > Date.now()) {
      return local.value;
    }
    memoryCache.delete(key);
  }
  return null;
}

export async function setCachedValue(key, value, ttlSeconds = 20) {
  const ttl = Math.max(1, Number(ttlSeconds) || 20);
  const redis = getRedisClient();
  if (redis && isRedisReady()) {
    try {
      await redis.set(`gridlok:cache:${key}`, JSON.stringify(value), 'EX', ttl);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis cache set failed');
    }
  }

  if (memoryCache.size >= MAX_MEM_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttl * 1000,
  });
}

export async function getOrSetCache(key, ttlSeconds, loaderFn) {
  const hit = await getCachedValue(key);
  if (hit !== null) {
    return hit;
  }
  if (inFlight.has(key)) {
    return inFlight.get(key);
  }
  const p = (async () => {
    try {
      const fresh = await loaderFn();
      await setCachedValue(key, fresh, ttlSeconds);
      return fresh;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, p);
  return p;
}

export async function invalidateCachePrefix(prefix) {
  for (const k of memoryCache.keys()) {
    if (k.startsWith(prefix)) {
      memoryCache.delete(k);
    }
  }
  const redis = getRedisClient();
  if (redis && isRedisReady()) {
    try {
      const pattern = `gridlok:cache:${prefix}*`;
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (err) {
      logger.warn({ err: err.message, prefix }, 'Redis cache invalidation error');
    }
  }
}
