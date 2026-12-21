import crypto from 'crypto';
import { getRedisClient, isRedisReady } from './redis.js';

export const TIME_CONTROLS = {
  blitz: {
    durationMs: 5 * 60 * 1000,
    maxRange: 300,
    mix: ['easy', 'easy', 'medium', 'medium'],
  },
  rapid: {
    durationMs: 10 * 60 * 1000,
    maxRange: 400,
    mix: ['easy', 'medium', 'medium', 'hard'],
  },
  classic: {
    durationMs: 20 * 60 * 1000,
    maxRange: 500,
    mix: ['easy', 'medium', 'medium', 'hard', 'hard'],
  },
};

class InMemoryQueueStore {
  constructor() {
    this.queues = { blitz: [], rapid: [], classic: [] };
  }

  async enqueue(timeControl, entry) {
    this.queues[timeControl].push(entry);
  }

  async removeByUserId(userId) {
    let removed = null;
    for (const tc of Object.keys(this.queues)) {
      const idx = this.queues[tc].findIndex((e) => e.userId === userId);
      if (idx !== -1) {
        [removed] = this.queues[tc].splice(idx, 1);
      }
    }
    return removed;
  }

  async findByUserId(userId) {
    for (const tc of Object.keys(this.queues)) {
      const found = this.queues[tc].find((e) => e.userId === userId);
      if (found) return found;
    }
    return null;
  }

  async getQueue(timeControl) {
    return this.queues[timeControl] || [];
  }

  async removePair(timeControl, userAId, userBId) {
    this.queues[timeControl] = this.queues[timeControl].filter(
      (e) => e.userId !== userAId && e.userId !== userBId
    );
  }
}

class RedisQueueStore {
  constructor() {
    this.fallback = new InMemoryQueueStore();
  }

  key(timeControl) {
    return `gridlok:queue:${timeControl}`;
  }

  userKey(userId) {
    return `gridlok:queue_user:${userId}`;
  }

  async enqueue(timeControl, entry) {
    const redis = getRedisClient();
    if (!redis) return this.fallback.enqueue(timeControl, entry);

    const payload = JSON.stringify(entry);
    await redis
      .multi()
      .hset(this.key(timeControl), entry.userId, payload)
      .set(this.userKey(entry.userId), timeControl, 'EX', 3600)
      .exec();
  }

  async removeByUserId(userId) {
    const redis = getRedisClient();
    if (!redis) return this.fallback.removeByUserId(userId);

    const tc = await redis.get(this.userKey(userId));
    if (!tc) return null;
    const raw = await redis.hget(this.key(tc), userId);
    await redis.multi().hdel(this.key(tc), userId).del(this.userKey(userId)).exec();
    return raw ? JSON.parse(raw) : null;
  }

  async findByUserId(userId) {
    const redis = getRedisClient();
    if (!redis) return this.fallback.findByUserId(userId);

    const tc = await redis.get(this.userKey(userId));
    if (!tc) return null;
    const raw = await redis.hget(this.key(tc), userId);
    return raw ? JSON.parse(raw) : null;
  }

  async getQueue(timeControl) {
    const redis = getRedisClient();
    if (!redis) return this.fallback.getQueue(timeControl);

    const hash = await redis.hgetall(this.key(timeControl));
    return Object.values(hash)
      .map((v) => JSON.parse(v))
      .sort((a, b) => a.joinedAt - b.joinedAt);
  }

  async removePair(timeControl, userAId, userBId) {
    const redis = getRedisClient();
    if (!redis) return this.fallback.removePair(timeControl, userAId, userBId);

    await redis
      .multi()
      .hdel(this.key(timeControl), userAId, userBId)
      .del(this.userKey(userAId), this.userKey(userBId))
      .exec();
  }
}

export const queueStore = new RedisQueueStore();

export function computeSearchRange(joinedAt, maxRange) {
  const waitedSec = Math.max(0, Math.floor((Date.now() - joinedAt) / 1000));
  const steps = Math.floor(waitedSec / 10);
  return Math.min(maxRange, 100 + steps * 50);
}

export async function joinQueue({ userId, username, rating, timeControl }) {
  if (!TIME_CONTROLS[timeControl]) {
    throw new Error('Invalid time control');
  }

  const existing = await queueStore.findByUserId(userId);
  if (existing) {
    throw new Error('Already in matchmaking queue');
  }

  const entry = {
    userId,
    username,
    rating,
    timeControl,
    joinedAt: Date.now(),
  };

  await queueStore.enqueue(timeControl, entry);
  return entry;
}

export async function leaveQueue(userId) {
  return queueStore.removeByUserId(userId);
}

export async function findMatchPair(timeControl) {
  const cfg = TIME_CONTROLS[timeControl];
  if (!cfg) return null;

  const redis = isRedisReady() ? getRedisClient() : null;
  const lockKey = `gridlok:lock:mm:${timeControl}`;
  const lockToken = crypto.randomBytes(8).toString('hex');

  if (redis) {
    const acquired = await redis.set(lockKey, lockToken, 'PX', 3000, 'NX');
    if (!acquired) return null;
  }

  try {
    const list = await queueStore.getQueue(timeControl);
    if (list.length < 2) return null;

    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const rangeA = computeSearchRange(a.joinedAt, cfg.maxRange);

      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.userId === b.userId) continue;

        const rangeB = computeSearchRange(b.joinedAt, cfg.maxRange);
        const allowedDiff = Math.max(rangeA, rangeB);
        if (Math.abs(a.rating - b.rating) <= allowedDiff) {
          await queueStore.removePair(timeControl, a.userId, b.userId);
          return [a, b];
        }
      }
    }

    return null;
  } finally {
    if (redis) {
      const current = await redis.get(lockKey).catch(() => null);
      if (current === lockToken) {
        await redis.del(lockKey).catch(() => {});
      }
    }
  }
}
