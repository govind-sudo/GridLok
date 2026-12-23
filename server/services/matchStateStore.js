import { getRedisClient, isRedisReady } from './redis.js';

const memoryLiveMatches = new Map();
const memoryAntiCheat = new Map();
const localLocks = new Map();

function liveKey(matchId) {
  return `gridlok:match:live:${matchId}`;
}

function acKey(matchId) {
  return `gridlok:match:ac:${matchId}`;
}

async function withMatchStateLock(matchId, fn) {
  const id = String(matchId);
  const prev = localLocks.get(id) || Promise.resolve();
  let release;
  const next = new Promise((res) => {
    release = res;
  });
  localLocks.set(id, prev.then(() => next));
  await prev;

  const redis = isRedisReady() ? getRedisClient() : null;
  const lockKey = `gridlok:match:lock:${id}`;
  let redisLockAcquired = false;

  if (redis) {
    for (let i = 0; i < 20; i += 1) {
      const ok = await redis.set(lockKey, '1', 'PX', 3000, 'NX').catch(() => null);
      if (ok) {
        redisLockAcquired = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  try {
    return await fn();
  } finally {
    if (redis && redisLockAcquired) {
      await redis.del(lockKey).catch(() => {});
    }
    if (localLocks.get(id) === next) {
      localLocks.delete(id);
    }
    release();
  }
}

export function buildLiveStateFromMatchDoc(match) {
  return {
    matchId: String(match._id),
    status: match.status,
    timeControl: match.timeControl,
    isRated: Boolean(match.isRated),
    startedAtMs: match.startedAt ? new Date(match.startedAt).getTime() : null,
    endsAtMs: match.endsAt ? new Date(match.endsAt).getTime() : null,
    problems: (match.problems || []).map((id) => String(id)),
    firstBloodSlot: match.firstBloodSlot ?? null,
    players: (match.players || []).map((p) => ({
      user: p.user ? String(p.user) : null,
      isBot: Boolean(p.isBot),
      username: p.username,
      avatarId: p.avatarId || 'bronze-01',
      frameTier: p.frameTier || 'bronze',
      xp: p.xp ?? 0,
      ratingBefore: p.ratingBefore ?? 1200,
      ratingAfter: p.ratingAfter ?? p.ratingBefore ?? 1200,
      score: p.score ?? 0,
      maxDeficit: p.maxDeficit ?? 0,
      xpEarned: p.xpEarned ?? 0,
      newBadges: [...(p.newBadges || [])],
      solvedProblems: (p.solvedProblems || []).map((sp) => ({
        problem: String(sp.problem),
        solvedAtMs: sp.solvedAtMs,
        difficulty: sp.difficulty || null,
        topics: sp.topics || [],
        solveTimeMs: sp.solveTimeMs ?? sp.solvedAtMs,
      })),
      wrongSubmissions: p.wrongSubmissions ?? 0,
    })),
    submissions: [...(match.submissions || [])],
  };
}

export async function initLiveMatchState(match) {
  const state = buildLiveStateFromMatchDoc(match);
  const id = state.matchId;
  memoryLiveMatches.set(id, state);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis.set(liveKey(id), JSON.stringify(state), 'EX', 7200).catch(() => {});
  }
  return state;
}

export async function getLiveMatchState(matchId) {
  const id = String(matchId);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    try {
      const raw = await redis.get(liveKey(id));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      memoryLiveMatches.set(id, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
  return memoryLiveMatches.get(id) || null;
}

export async function mutateLiveMatchState(matchId, mutatorFn) {
  const id = String(matchId);
  return withMatchStateLock(id, async () => {
    const state = await getLiveMatchState(id);
    if (!state) return null;
    const outcome = await mutatorFn(state);
    memoryLiveMatches.set(id, state);
    const redis = isRedisReady() ? getRedisClient() : null;
    if (redis) {
      await redis.set(liveKey(id), JSON.stringify(state), 'EX', 7200).catch(() => {});
    }
    return { state, outcome };
  });
}

export async function appendLiveAntiCheatEvent(matchId, event) {
  const id = String(matchId);
  const serialized = JSON.stringify(event);
  if (!memoryAntiCheat.has(id)) memoryAntiCheat.set(id, []);
  memoryAntiCheat.get(id).push(event);

  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis
      .multi()
      .rpush(acKey(id), serialized)
      .expire(acKey(id), 7200)
      .exec()
      .catch(() => {});
  }
}

export async function getLiveAntiCheatEvents(matchId) {
  const id = String(matchId);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    try {
      const items = await redis.lrange(acKey(id), 0, -1);
      return items && items.length > 0 ? items.map((s) => JSON.parse(s)) : [];
    } catch {
      return [];
    }
  }
  return [...(memoryAntiCheat.get(id) || [])];
}

export async function consumeLiveMatchForFlush(matchId) {
  const id = String(matchId);
  const state = await getLiveMatchState(id);
  const antiCheatEvents = await getLiveAntiCheatEvents(id);
  memoryLiveMatches.delete(id);
  memoryAntiCheat.delete(id);

  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis.del(liveKey(id), acKey(id), `gridlok:match:${id}`, `gridlok:prematch:${id}`).catch(() => {});
  }
  return { state, antiCheatEvents };
}

/**
 * Validates that recovered live state from Redis is complete and structurally consistent
 * with the authoritative MongoDB Match document. Never returns true for partial/corrupted state.
 */
export function validateLiveMatchState(state, dbMatch) {
  if (!state || typeof state !== 'object' || !dbMatch) return false;
  if (String(state.matchId) !== String(dbMatch._id)) return false;
  if (state.status !== 'active') return false;

  const dbProblems = dbMatch.problems || [];
  if (!Array.isArray(state.problems) || state.problems.length !== dbProblems.length) {
    return false;
  }
  for (let i = 0; i < dbProblems.length; i += 1) {
    if (String(state.problems[i]) !== String(dbProblems[i])) return false;
  }

  if (!Array.isArray(state.players) || state.players.length !== 2) return false;
  for (let s = 0; s < 2; s += 1) {
    const sp = state.players[s];
    const dp = dbMatch.players?.[s];
    if (!sp || !dp) return false;
    if (String(sp.user || '') !== String(dp.user || '')) return false;
    if (typeof sp.score !== 'number' || !Number.isFinite(sp.score) || sp.score < 0) return false;
    if (typeof sp.wrongSubmissions !== 'number' || !Number.isFinite(sp.wrongSubmissions) || sp.wrongSubmissions < 0) {
      return false;
    }
    if (!Array.isArray(sp.solvedProblems)) return false;
  }

  if (typeof state.startedAtMs !== 'number' || state.startedAtMs <= 0) return false;
  if (typeof state.endsAtMs !== 'number' || state.endsAtMs <= state.startedAtMs) return false;
  if (dbMatch.endsAt) {
    const dbEndsMs = new Date(dbMatch.endsAt).getTime();
    if (Math.abs(state.endsAtMs - dbEndsMs) > 5000) return false;
  }

  return true;
}
