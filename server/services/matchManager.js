import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { computeSubmissionSuspicion, evaluateMatchAntiCheat } from './antiCheat.js';
import { clearBotTimers, recordBotSolve, scheduleBotProgress } from './bot.js';
import {
  evaluateCases,
  resolveRunCases,
  JudgeBusyError,
  JudgeCircuitOpenError,
} from './judge.js';
import { logger } from './logger.js';
import { TIME_CONTROLS } from './matchmaking.js';
import { applyMatchRatings } from './rating.js';
import { getRedisClient, isRedisReady } from './redis.js';
import {
  appendLiveAntiCheatEvent,
  consumeLiveMatchForFlush,
  getLiveAntiCheatEvents,
  getLiveMatchState,
  initLiveMatchState,
  mutateLiveMatchState,
  validateLiveMatchState,
} from './matchStateStore.js';
import { recordProblemAttempt, updateUserProblemStatus } from './problemStats.js';
import { recordMatchEndProgression, recordSolveProgression } from './progression.js';

const PRE_MATCH_DELAY_MS = 3000;
const RECONNECT_GRACE_MS = 30000;

let ioInstance = null;
const preMatchTimers = new Map();
const endMatchTimers = new Map();
const preMatchMeta = new Map();
const disconnectTimers = new Map();
const botTimersMap = new Map();
const finishingLocks = new Set();
const matchActionTimestamps = new Map();

const PROBLEM_META_FIELDS = 'title slug difficulty points topics timeControls';
let activeProblemCache = { items: null, fetchedAt: 0 };

export function invalidateProblemCache() {
  activeProblemCache = { items: null, fetchedAt: 0 };
}

async function getActiveProblemMetaList() {
  if (activeProblemCache.items && Date.now() - activeProblemCache.fetchedAt < 60000) {
    return activeProblemCache.items;
  }
  const items = await Problem.find({ isActive: { $ne: false } })
    .select('_id difficulty timeControls points topics')
    .lean();
  activeProblemCache = { items, fetchedAt: Date.now() };
  return items;
}

async function fetchOrderedProblemMeta(problemIds) {
  const docs = await Problem.find({ _id: { $in: problemIds } })
    .select(PROBLEM_META_FIELDS)
    .lean();
  return problemIds.map((pid) => docs.find((p) => String(p._id) === String(pid))).filter(Boolean);
}

async function fetchSingleSanitizedProblem(problemId) {
  const doc = await Problem.findById(problemId)
    .select('-referenceSolution -stats')
    .lean();
  return doc ? sanitizeProblemForMatch(doc) : null;
}

export function initMatchManager(io) {
  ioInstance = io;
}

async function syncLiveStateToRedis(match) {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(
      `gridlok:match:${match._id}`,
      JSON.stringify({
        matchId: String(match._id),
        status: match.status,
        timeControl: match.timeControl,
        endsAt: match.endsAt,
        scores: match.players.map((p) => p.score),
      }),
      'EX',
      3600
    );
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed syncing live match state to Redis');
  }
}

async function setPreMatchDeadline(matchId, preMatchEndsAt) {
  const id = String(matchId);
  preMatchMeta.set(id, preMatchEndsAt);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis.set(`gridlok:prematch:${id}`, String(preMatchEndsAt), 'EX', 120).catch(() => {});
  }
}

async function getPreMatchDeadline(matchId) {
  const id = String(matchId);
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    const val = await redis.get(`gridlok:prematch:${id}`).catch(() => null);
    if (val) return Number(val);
  }
  return preMatchMeta.get(id) || Date.now() + PRE_MATCH_DELAY_MS;
}

async function setDisconnectDeadline(matchId, uid, deadlineMs) {
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis
      .set(`gridlok:disconnect:${matchId}:${uid}`, String(deadlineMs), 'PX', RECONNECT_GRACE_MS + 10000)
      .catch(() => {});
  }
}

async function getDisconnectDeadline(matchId, uid) {
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    const val = await redis.get(`gridlok:disconnect:${matchId}:${uid}`).catch(() => null);
    return val ? Number(val) : null;
  }
  return disconnectTimers.get(`${matchId}:${uid}`)?.deadlineMs ?? null;
}

async function clearDisconnectDeadline(matchId, uid) {
  const redis = isRedisReady() ? getRedisClient() : null;
  if (redis) {
    await redis.del(`gridlok:disconnect:${matchId}:${uid}`).catch(() => {});
  }
}

async function clearLiveStateFromRedis(matchId) {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.del(`gridlok:match:${matchId}`, `gridlok:prematch:${matchId}`);
  } catch {
    // Ignore cleanup errors
  }
}

export function sanitizeProblemForMatch(problem) {
  const visibleTestCases = (problem.testCases || [])
    .filter((tc) => !tc.isHidden)
    .map((tc, index) => ({
      index,
      input: tc.input,
      explanation: tc.explanation || '',
    }));

  return {
    _id: problem._id,
    title: problem.title,
    slug: problem.slug,
    difficulty: problem.difficulty,
    points: problem.points,
    description: problem.description,
    constraints: problem.constraints,
    examples: problem.examples,
    topics: problem.topics,
    functionName: problem.functionName,
    params: problem.params,
    returnType: problem.returnType,
    compareMode: problem.compareMode,
    starterCode: problem.starterCode,
    visibleTestCases,
    totalTestCases: problem.testCases?.length || 0,
  };
}

function getParticipantSlot(match, userId) {
  const uid = String(userId);
  return match.players.findIndex((p) => p.user && String(p.user) === uid);
}

function formatPlayersSummary(match, populatedProblems) {
  return match.players.map((p) => {
    const solvedIndices = p.solvedProblems.map((sp) =>
      populatedProblems.findIndex((prob) => String(prob._id) === String(sp.problem))
    );
    return {
      userId: p.user ? String(p.user) : null,
      isBot: Boolean(p.isBot),
      username: p.username,
      avatarId: p.avatarId || (p.isBot ? 'platinum-03' : 'bronze-01'),
      frameTier: p.frameTier || (p.isBot ? 'platinum' : 'bronze'),
      xp: p.xp ?? 0,
      ratingBefore: p.ratingBefore,
      ratingAfter: p.ratingAfter,
      delta: p.ratingAfter - p.ratingBefore,
      score: p.score,
      xpEarned: p.xpEarned ?? 0,
      newBadges: p.newBadges || [],
      solvedCount: p.solvedProblems.length,
      wrongSubmissions: p.wrongSubmissions,
      solvedIndices,
    };
  });
}

function buildResultPayload(match, populatedProblems) {
  const problemBreakdown = populatedProblems.map((prob) => {
    const findSolveTime = (player) => {
      const entry = player.solvedProblems.find(
        (sp) => String(sp.problem) === String(prob._id)
      );
      return entry ? entry.solvedAtMs : null;
    };
    return {
      problemId: String(prob._id),
      title: prob.title,
      difficulty: prob.difficulty,
      points: prob.points,
      topics: prob.topics || [],
      solvedAtMs: [
        findSolveTime(match.players[0]),
        findSolveTime(match.players[1]),
      ],
    };
  });

  return {
    matchId: String(match._id),
    status: 'finished',
    rawStatus: match.status,
    timeControl: match.timeControl,
    isRated: match.isRated,
    winnerSlot: match.winnerSlot,
    winnerId: match.winner ? String(match.winner) : null,
    resultReason: match.resultReason,
    startedAt: match.startedAt,
    endsAt: match.endsAt,
    serverNow: Date.now(),
    firstBloodSlot: match.firstBloodSlot ?? null,
    players: formatPlayersSummary(match, populatedProblems),
    problemBreakdown,
  };
}

export async function buildViewerMatchState(match, viewerUserId) {
  const orderedProblems = await fetchOrderedProblemMeta(match.problems);

  if (
    match.status === 'finished' ||
    match.status === 'under review' ||
    match.status === 'voided'
  ) {
    return buildResultPayload(match, orderedProblems);
  }

  // Prefer live Redis/memory state for active matches to read zero-lag scores without extra Mongo writes
  const liveState = match.status === 'active' ? await getLiveMatchState(match._id) : null;
  const viewDoc = liveState || match;

  const viewerSlot = getParticipantSlot(viewDoc, viewerUserId);
  const opponentSlot = viewerSlot === 0 ? 1 : 0;
  const opponent = viewDoc.players[opponentSlot];
  const oppDisconnectDeadline = opponent?.user
    ? await getDisconnectDeadline(match._id, opponent.user)
    : null;

  const base = {
    matchId: String(match._id),
    status: viewDoc.status,
    timeControl: viewDoc.timeControl,
    isRated: viewDoc.isRated,
    viewerSlot,
    totalProblems: orderedProblems.length,
    problemMeta: orderedProblems.map((p) => ({
      difficulty: p.difficulty,
      points: p.points,
      topics: p.topics || [],
    })),
    firstBloodSlot: viewDoc.firstBloodSlot ?? null,
    players: formatPlayersSummary(viewDoc, orderedProblems),
    serverNow: Date.now(),
    opponentDisconnectDeadline: oppDisconnectDeadline,
  };

  if (match.status === 'waiting') {
    return {
      ...base,
      preMatchEndsAt: await getPreMatchDeadline(match._id),
    };
  }

  const viewer = viewDoc.players[viewerSlot];
  const currentIdx = viewer.solvedProblems.length;
  const currentProblem =
    currentIdx < orderedProblems.length
      ? await fetchSingleSanitizedProblem(orderedProblems[currentIdx]._id)
      : null;

  return {
    ...base,
    startedAt: match.startedAt,
    endsAt: match.endsAt,
    currentProblemIndex: currentIdx,
    currentProblem,
  };
}

async function selectProblemsForMatch({ playerIds, timeControl }) {
  const mix = TIME_CONTROLS[timeControl].mix;
  const humanIds = playerIds.filter(Boolean);

  const [practiceSolvedIds, pastMatches] = await Promise.all([
    Submission.distinct('problemId', {
      userId: { $in: humanIds },
      status: 'accepted',
    }),
    Match.find({ 'players.user': { $in: humanIds } })
      .select('players.solvedProblems')
      .lean(),
  ]);

  const excluded = new Set(practiceSolvedIds.map((id) => String(id)));
  for (const m of pastMatches) {
    for (const p of m.players || []) {
      for (const sp of p.solvedProblems || []) {
        excluded.add(String(sp.problem));
      }
    }
  }

  const allProblems = await getActiveProblemMetaList();
  const usedInMatch = new Set();
  const chosen = [];

  for (const diff of mix) {
    const matchTimeControl = (p) =>
      !p.timeControls?.length || p.timeControls.includes(timeControl);

    const freshPool = allProblems.filter(
      (p) =>
        p.difficulty === diff &&
        matchTimeControl(p) &&
        !excluded.has(String(p._id)) &&
        !usedInMatch.has(String(p._id))
    );
    const fallbackPool = allProblems.filter(
      (p) =>
        p.difficulty === diff &&
        matchTimeControl(p) &&
        !usedInMatch.has(String(p._id))
    );
    const anyDiffPool = allProblems.filter(
      (p) => p.difficulty === diff && !usedInMatch.has(String(p._id))
    );
    const pool =
      freshPool.length > 0
        ? freshPool
        : fallbackPool.length > 0
          ? fallbackPool
          : anyDiffPool;

    if (pool.length === 0) {
      throw new Error(`Not enough ${diff} problems in database`);
    }

    const pick = pool[Math.floor(Math.random() * pool.length)];
    usedInMatch.add(String(pick._id));
    chosen.push(pick);
  }

  return chosen;
}

export async function getActiveMatchForUser(userId) {
  return Match.findOne({
    'players.user': userId,
    status: { $in: ['waiting', 'active'] },
  });
}

function resolveTimeoutWinner(match) {
  const [p0, p1] = match.players;
  if (p0.score !== p1.score) {
    return p0.score > p1.score ? 0 : 1;
  }

  if (p0.score > 0) {
    const last0 = Math.max(...p0.solvedProblems.map((s) => s.solvedAtMs));
    const last1 = Math.max(...p1.solvedProblems.map((s) => s.solvedAtMs));
    if (last0 !== last1) {
      return last0 < last1 ? 0 : 1;
    }
  }

  if (p0.wrongSubmissions !== p1.wrongSubmissions) {
    return p0.wrongSubmissions < p1.wrongSubmissions ? 0 : 1;
  }

  return null;
}

function clearAllTimersForMatch(matchId) {
  const id = String(matchId);
  if (preMatchTimers.has(id)) {
    clearTimeout(preMatchTimers.get(id));
    preMatchTimers.delete(id);
  }
  if (endMatchTimers.has(id)) {
    clearTimeout(endMatchTimers.get(id));
    endMatchTimers.delete(id);
  }
  preMatchMeta.delete(id);
  clearBotTimers(id, botTimersMap);

  for (const [key, entry] of disconnectTimers.entries()) {
    if (key.startsWith(`${id}:`)) {
      clearTimeout(entry.timer);
      disconnectTimers.delete(key);
    }
  }
}

export async function finishMatch(matchId, forcedWinnerSlot, reason) {
  const id = String(matchId);
  if (finishingLocks.has(id)) return null;
  finishingLocks.add(id);

  try {
    const claimed = await Match.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ['waiting', 'active'] },
        ratingApplied: { $ne: true },
      },
      {
        $set: { status: 'finishing', ratingApplied: true },
      },
      { new: true }
    );
    if (!claimed) {
      return null;
    }

    clearAllTimersForMatch(id);
    const { state: liveState, antiCheatEvents: batchedAc } = await consumeLiveMatchForFlush(id);
    await clearLiveStateFromRedis(id);

    // Merge Redis live progress + batched anti-cheat events back for final atomic Mongo persistence
    const effectivePlayers = liveState?.players || claimed.players;
    const effectiveFirstBlood = liveState?.firstBloodSlot ?? claimed.firstBloodSlot ?? null;
    const effectiveSubmissions = liveState?.submissions?.length
      ? liveState.submissions
      : claimed.submissions || [];
    const effectiveAcEvents = batchedAc?.length
      ? batchedAc
      : claimed.antiCheatEvents || [];

    const workingForEval = {
      ...claimed.toObject(),
      players: effectivePlayers,
      firstBloodSlot: effectiveFirstBlood,
      submissions: effectiveSubmissions,
      antiCheatEvents: effectiveAcEvents,
    };

    const winnerSlot =
      forcedWinnerSlot !== undefined && forcedWinnerSlot !== null
        ? forcedWinnerSlot
        : resolveTimeoutWinner(workingForEval);

    const resultReason =
      winnerSlot === null && reason === 'timeout' ? 'draw' : reason;

    let ratingAfter0 = claimed.players[0].ratingBefore;
    let ratingAfter1 = claimed.players[1].ratingBefore;

    if (
      claimed.isRated &&
      claimed.players[0].user &&
      claimed.players[1].user
    ) {
      const elo = await applyMatchRatings({
        userAId: claimed.players[0].user,
        userBId: claimed.players[1].user,
        timeControl: claimed.timeControl,
        winnerSlot,
      });
      ratingAfter0 = elo.playerA.ratingAfter;
      ratingAfter1 = elo.playerB.ratingAfter;
    }

    const orderedProblems = await fetchOrderedProblemMeta(claimed.problems);
    const problemsById = new Map(orderedProblems.map((p) => [String(p._id), p]));

    const antiCheat = evaluateMatchAntiCheat(workingForEval, problemsById);
    const finalStatus = antiCheat.flagged ? 'under review' : 'finished';

    if (antiCheat.flagged) {
      logger.warn(
        { matchId: id, reason: antiCheat.flagReason, similarity: antiCheat.similarityScore },
        'Match flagged for anti-cheat review'
      );
    }

    // Batch solve progressions + end-of-match progression together at match end
    for (let s = 0; s < 2; s += 1) {
      const p = effectivePlayers[s];
      if (!p?.user) continue;
      let solveXp = 0;
      const solveBadges = [];
      for (const sp of p.solvedProblems || []) {
        const probMeta = problemsById.get(String(sp.problem));
        if (!probMeta) continue;
        try {
          const spRes = await recordSolveProgression({
            userId: p.user,
            problem: probMeta,
            isMatch: true,
            solveTimeMs: sp.solveTimeMs ?? sp.solvedAtMs,
          });
          solveXp += spRes.xpEarned || 0;
          solveBadges.push(...(spRes.newBadges || []));
        } catch {
          // Non-blocking
        }
      }
      try {
        const prog = await recordMatchEndProgression({
          userId: p.user,
          timeControl: claimed.timeControl,
          won: winnerSlot === s,
          isDraw: winnerSlot === null,
          gotFirstBlood: effectiveFirstBlood === s,
          wasComeback: (p.maxDeficit || 0) >= 2,
          wrongCount: p.wrongSubmissions || 0,
        });
        p.xpEarned = (p.xpEarned || 0) + solveXp + prog.xpEarned;
        p.newBadges = [...new Set([...(p.newBadges || []), ...solveBadges, ...prog.newBadges])];
      } catch (progErr) {
        logger.warn({ err: progErr.message }, 'Progression update skipped');
      }
    }

    effectivePlayers[0].ratingAfter = ratingAfter0;
    effectivePlayers[1].ratingAfter = ratingAfter1;

    const winnerUserId =
      winnerSlot !== null && claimed.players[winnerSlot]?.user
        ? claimed.players[winnerSlot].user
        : null;

    const updated = await Match.findOneAndUpdate(
      { _id: id, status: 'finishing' },
      {
        $set: {
          status: finalStatus,
          winner: winnerUserId,
          winnerSlot,
          resultReason,
          firstBloodSlot: effectiveFirstBlood,
          flagReason: antiCheat.flagReason,
          similarityScore: antiCheat.similarityScore,
          antiCheatEvents: effectiveAcEvents,
          submissions: effectiveSubmissions,
          players: effectivePlayers,
        },
      },
      { new: true }
    );

    if (!updated) return null;

    const payload = buildResultPayload(updated, orderedProblems);
    if (ioInstance) {
      ioInstance.to(`match:${id}`).emit('match:end', payload);
      for (const p of updated.players) {
        if (p.user) {
          ioInstance.to(`user:${p.user}`).emit('match:end', payload);
        }
      }
    }

    return updated;
  } finally {
    finishingLocks.delete(id);
  }
}

async function activateMatch(matchId) {
  const id = String(matchId);
  preMatchTimers.delete(id);
  preMatchMeta.delete(id);

  const match = await Match.findById(id);
  if (!match || match.status !== 'waiting') return;

  const durationMs = TIME_CONTROLS[match.timeControl].durationMs;
  const startedAt = new Date();
  const endsAt = new Date(startedAt.getTime() + durationMs);

  match.status = 'active';
  match.startedAt = startedAt;
  match.endsAt = endsAt;
  await match.save();
  await initLiveMatchState(match);
  await syncLiveStateToRedis(match);

  const endTimer = setTimeout(() => {
    finishMatch(id, null, 'timeout').catch((err) =>
      logger.error({ err: err.message, matchId: id }, 'Match timeout error')
    );
  }, durationMs);
  endTimer.unref?.();
  endMatchTimers.set(id, endTimer);

  const orderedProblems = await fetchOrderedProblemMeta(match.problems);

  if (!match.isRated && match.players[1]?.isBot) {
    scheduleBotProgress({
      matchId: id,
      problems: orderedProblems,
      botTimersMap,
      onBotSolveProblem: async ({ problem }) => {
        const res = await recordBotSolve({ matchId: id, problem });
        if (!res) return;

        if (ioInstance && match.players[0]?.user) {
          ioInstance
            .to(`user:${match.players[0].user}`)
            .emit('match:opponent_progress', {
              matchId: id,
              players: formatPlayersSummary(res.match, orderedProblems),
              firstBloodSlot: res.match.firstBloodSlot ?? null,
              solved: true,
              message: 'GridBot-v1 solved a problem!',
            });
        }

        if (res.botSolvedAll) {
          await finishMatch(id, 1, 'all-solved');
        }
      },
    });
  }

  if (ioInstance) {
    for (const p of match.players) {
      if (p.user) {
        const state = await buildViewerMatchState(match, p.user);
        ioInstance.to(`user:${p.user}`).emit('match:start', state);
      }
    }
  }
}

export async function createMatch({ playersInfo, timeControl, isRated = true }) {
  const playerIds = playersInfo.map((p) => p.userId).filter(Boolean);
  const selectedProblems = await selectProblemsForMatch({
    playerIds,
    timeControl,
  });

  const playersDocs = await Promise.all(
    playersInfo.map(async (info) => {
      if (info.isBot) {
        return {
          user: null,
          isBot: true,
          username: info.username,
          avatarId: 'platinum-03',
          frameTier: 'platinum',
          xp: 2400,
          ratingBefore: 1200,
          ratingAfter: 1200,
          score: 0,
          solvedProblems: [],
          wrongSubmissions: 0,
        };
      }
      const user = await User.findById(info.userId).select('username ratings avatarId frameTier xp');
      const r = user.ratings?.[timeControl] ?? 1200;
      return {
        user: user._id,
        isBot: false,
        username: user.username,
        avatarId: user.avatarId || 'bronze-01',
        frameTier: user.frameTier || 'bronze',
        xp: user.xp ?? 0,
        ratingBefore: r,
        ratingAfter: r,
        score: 0,
        solvedProblems: [],
        wrongSubmissions: 0,
      };
    })
  );

  const match = await Match.create({
    players: playersDocs,
    problems: selectedProblems.map((p) => p._id),
    timeControl,
    isRated,
    status: 'waiting',
  });

  const matchId = String(match._id);
  const preMatchEndsAt = Date.now() + PRE_MATCH_DELAY_MS;
  await setPreMatchDeadline(matchId, preMatchEndsAt);
  await syncLiveStateToRedis(match);

  const foundPayload = {
    matchId,
    timeControl,
    isRated,
    preMatchEndsAt,
    serverNow: Date.now(),
    players: formatPlayersSummary(match, selectedProblems),
  };

  if (ioInstance) {
    for (const p of playersDocs) {
      if (p.user) {
        const sockets = await ioInstance.in(`user:${p.user}`).fetchSockets();
        for (const s of sockets) {
          s.join(`match:${matchId}`);
        }
        ioInstance.to(`user:${p.user}`).emit('match:found', foundPayload);
      }
    }
  }

  const preTimer = setTimeout(() => {
    activateMatch(matchId).catch((err) =>
      logger.error({ err: err.message, matchId }, 'Activate match error')
    );
  }, PRE_MATCH_DELAY_MS);
  preMatchTimers.set(matchId, preTimer);

  return match;
}

async function checkRateLimit(userId) {
  const key = String(userId);
  if (isRedisReady()) {
    try {
      const redis = getRedisClient();
      const rk = `gridlok:rl:match_act:${key}`;
      const ok = await redis.set(rk, '1', 'PX', 2000, 'NX');
      if (!ok) {
        const ttl = Math.max(100, await redis.pttl(rk));
        return Math.ceil(ttl / 1000);
      }
      return 0;
    } catch {
      // Fallback to local map
    }
  }

  const now = Date.now();
  const prev = matchActionTimestamps.get(key) || 0;
  if (now - prev < 2000) {
    return Math.ceil((2000 - (now - prev)) / 1000);
  }
  matchActionTimestamps.set(key, now);
  return 0;
}

export async function recordAntiCheatEvent({
  matchId,
  userId,
  username,
  type,
  durationMs = 0,
  length = 0,
}) {
  if (!['tab_switch', 'large_paste'].includes(type)) return;
  let state = await getLiveMatchState(matchId);
  if (!state) {
    const doc = await Match.findById(matchId);
    if (!doc) return;
    state = doc;
  }
  if (!state.isRated || state.status !== 'active') return;
  if (getParticipantSlot(state, userId) === -1) return;

  await appendLiveAntiCheatEvent(matchId, {
    user: userId,
    username,
    type,
    timestamp: new Date(),
    durationMs: Math.max(0, Number(durationMs) || 0),
    length: Math.max(0, Number(length) || 0),
  });
}

export async function handleMatchRun({ socket, matchId, language, code, customTestCases }) {
  const userId = String(socket.user._id);
  const waitSec = await checkRateLimit(userId);
  if (waitSec > 0) {
    return socket.emit('match:error', {
      message: `Rate limit: wait ${waitSec}s before running again.`,
    });
  }

  let match = await getLiveMatchState(matchId);
  if (!match) {
    match = await Match.findById(matchId);
  }
  if (!match) {
    return socket.emit('match:error', { message: 'Match not found' });
  }
  const slot = getParticipantSlot(match, userId);
  if (slot === -1) {
    return socket.emit('match:error', { message: 'Not a participant in this match' });
  }
  const endsAtMs = match.endsAtMs || (match.endsAt ? new Date(match.endsAt).getTime() : 0);
  if (match.status !== 'active' || !endsAtMs || Date.now() > endsAtMs) {
    return socket.emit('match:error', { message: 'Match is no longer active' });
  }

  const player = match.players[slot];
  const curIdx = player.solvedProblems.length;
  if (curIdx >= match.problems.length) {
    return socket.emit('match:error', { message: 'All problems already solved' });
  }

  const problem = await Problem.findById(match.problems[curIdx]).lean();
  const casesToRun = resolveRunCases(problem, customTestCases, { maxCustom: 10 });

  try {
    const execution = await evaluateCases(problem, code, language, casesToRun, {
      userId,
      source: 'match',
    });

    socket.emit('match:run_result', {
      mode: 'run',
      problemId: String(problem._id),
      status: execution.status,
      passed: execution.passed,
      passedCount: execution.passedCount,
      totalCount: execution.totalCount,
      customCount: execution.customCount,
      runtimeMs: execution.runtimeMs,
      compileError: execution.compileError,
      cases: execution.cases,
    });
  } catch (err) {
    if (err instanceof JudgeCircuitOpenError) {
      await voidMatchDueToJudgeOutage(match._id, 'judge-outage');
      return socket.emit('match:error', {
        message: 'Judge service outage detected — match voided with no rating change.',
        circuitOpen: true,
      });
    }
    if (err instanceof JudgeBusyError) {
      return socket.emit('match:error', {
        message: err.message || 'judge busy, retrying',
        busy: true,
        position: err.position ?? null,
      });
    }
    throw err;
  }
}

export async function handleMatchSubmit({ socket, matchId, language, code }) {
  const userId = String(socket.user._id);
  const waitSec = await checkRateLimit(userId);
  if (waitSec > 0) {
    return socket.emit('match:error', {
      message: `Rate limit: wait ${waitSec}s before submitting again.`,
    });
  }

  let match = await getLiveMatchState(matchId);
  if (!match) {
    const dbDoc = await Match.findById(matchId);
    if (dbDoc) {
      match = await initLiveMatchState(dbDoc);
    }
  }
  if (!match) {
    return socket.emit('match:error', { message: 'Match not found' });
  }
  const slot = getParticipantSlot(match, userId);
  if (slot === -1) {
    return socket.emit('match:error', { message: 'Not a participant in this match' });
  }
  const endsAtMs = match.endsAtMs || (match.endsAt ? new Date(match.endsAt).getTime() : 0);
  if (match.status !== 'active' || !endsAtMs || Date.now() > endsAtMs) {
    return socket.emit('match:error', { message: 'Submission rejected: match has ended' });
  }

  const player = match.players[slot];
  const curIdx = player.solvedProblems.length;
  if (curIdx >= match.problems.length) {
    return socket.emit('match:error', { message: 'All problems already solved' });
  }

  const problem = await Problem.findById(match.problems[curIdx]).lean();
  const allCases = problem.testCases.map((tc) => ({
    input: tc.input,
    expected: tc.expected,
    isHidden: Boolean(tc.isHidden),
    hasExpected: true,
  }));

  let execution;
  try {
    execution = await evaluateCases(problem, code, language, allCases, {
      userId,
      source: 'match',
    });
  } catch (err) {
    if (err instanceof JudgeCircuitOpenError) {
      await voidMatchDueToJudgeOutage(match.matchId || match._id, 'judge-outage');
      return socket.emit('match:error', {
        message: 'Judge service outage detected — match voided with no rating change.',
        circuitOpen: true,
      });
    }
    if (err instanceof JudgeBusyError) {
      return socket.emit('match:error', {
        message: err.message || 'judge busy, retrying',
        busy: true,
        position: err.position ?? null,
      });
    }
    throw err;
  }

  const acSnapshot = match.isRated ? await getLiveAntiCheatEvents(matchId) : [];
  const orderedProblems = await fetchOrderedProblemMeta(match.problems);

  let rejectedReason = null;
  let nextIdxAfter = curIdx;
  let solvedAll = false;
  let isFirstBloodNow = false;
  let problemSolveTimeMs = 0;

  const mutated = await mutateLiveMatchState(matchId, (live) => {
    if (!live || live.status !== 'active' || !live.endsAtMs || Date.now() > live.endsAtMs) {
      rejectedReason = 'Submission arrived after match ended';
      return false;
    }
    const freshPlayer = live.players[slot];
    if (freshPlayer.solvedProblems.length !== curIdx) {
      rejectedReason = 'Problem already solved';
      return false;
    }

    const nowMs = Date.now();
    const startMs = live.startedAtMs;
    const prevSolveOffset =
      freshPlayer.solvedProblems.length > 0
        ? freshPlayer.solvedProblems[freshPlayer.solvedProblems.length - 1].solvedAtMs
        : 0;
    problemSolveTimeMs = Math.max(0, nowMs - (startMs + prevSolveOffset));

    if (live.isRated) {
      const userEvents = acSnapshot.filter((e) => String(e.user) === userId);
      const { suspicionScore, suspicionReasons } = computeSubmissionSuspicion({
        difficulty: problem.difficulty,
        solveTimeMs: problemSolveTimeMs,
        userEvents,
        nowMs,
      });

      live.submissions.push({
        user: socket.user._id,
        slot,
        problem: problem._id,
        language,
        code,
        passed: execution.passed,
        solveTimeMs: problemSolveTimeMs,
        suspicionScore,
        suspicionReasons,
      });
    }

    if (execution.passed) {
      const solvedAtMs = Math.max(0, nowMs - startMs);
      freshPlayer.solvedProblems.push({
        problem: String(problem._id),
        solvedAtMs,
        solveTimeMs: problemSolveTimeMs,
      });
      freshPlayer.score += problem.points;

      if (live.firstBloodSlot === null || live.firstBloodSlot === undefined) {
        live.firstBloodSlot = slot;
        isFirstBloodNow = true;
      }

      const oppSlot = slot === 0 ? 1 : 0;
      const oppPlayer = live.players[oppSlot];
      const oppDeficit = freshPlayer.score - (oppPlayer.score || 0);
      if (oppDeficit > (oppPlayer.maxDeficit || 0)) {
        oppPlayer.maxDeficit = oppDeficit;
      }

      nextIdxAfter = freshPlayer.solvedProblems.length;
      if (nextIdxAfter >= orderedProblems.length) {
        solvedAll = true;
      }
    } else {
      freshPlayer.wrongSubmissions += 1;
    }
    return true;
  });

  if (!mutated || !mutated.outcome) {
    return socket.emit('match:error', { message: rejectedReason || 'Submission rejected' });
  }

  const freshMatch = mutated.state;
  const freshPlayer = freshMatch.players[slot];
  const rawFailure = execution.cases.find((c) => c.hasExpected && c.status !== 'passed') || null;
  const firstFailure = rawFailure
    ? rawFailure.isHidden
      ? { index: rawFailure.index, isHidden: true, status: rawFailure.status }
      : rawFailure
    : null;

  let nextProblem = null;
  if (execution.passed && nextIdxAfter < orderedProblems.length) {
    nextProblem = await fetchSingleSanitizedProblem(orderedProblems[nextIdxAfter]._id);
  }

  recordProblemAttempt({
    problemId: problem._id,
    passed: execution.passed,
    solveTimeMs: problemSolveTimeMs,
  });

  updateUserProblemStatus({
    userId: socket.user._id,
    problemId: problem._id,
    passed: execution.passed,
    runtimeMs: execution.runtimeMs,
  });

  await syncLiveStateToRedis({ ...freshMatch, _id: freshMatch.matchId });

  socket.emit('match:submit_result', {
    mode: 'submit',
    problemId: String(problem._id),
    status: execution.status,
    passed: execution.passed,
    passedCount: execution.passedCount,
    totalCount: execution.totalCount,
    customCount: execution.customCount,
    runtimeMs: execution.runtimeMs,
    compileError: execution.compileError,
    firstFailure,
    cases: execution.cases,
    nextProblemIndex: freshPlayer.solvedProblems.length,
    nextProblem,
    firstBloodSlot: freshMatch.firstBloodSlot ?? null,
    isFirstBloodNow,
    xpEarned: 0,
    newBadges: [],
    players: formatPlayersSummary(freshMatch, orderedProblems),
  });

  const opponent = freshMatch.players[slot === 0 ? 1 : 0];
  if (ioInstance && opponent?.user) {
    ioInstance.to(`user:${opponent.user}`).emit('match:opponent_progress', {
      matchId: String(freshMatch.matchId),
      players: formatPlayersSummary(freshMatch, orderedProblems),
      firstBloodSlot: freshMatch.firstBloodSlot ?? null,
      solved: execution.passed,
      message: execution.passed
        ? `${freshPlayer.username} solved a problem!`
        : `${freshPlayer.username} submitted`,
    });
  }

  if (solvedAll) {
    await finishMatch(freshMatch.matchId, slot, 'all-solved');
  }
}

export async function handleUserDisconnect(userId) {
  const uid = String(userId);
  const match = await getActiveMatchForUser(uid);
  if (!match) return;

  const matchId = String(match._id);
  const slot = getParticipantSlot(match, uid);
  if (slot === -1) return;

  const key = `${matchId}:${uid}`;
  if (disconnectTimers.has(key)) return;
  const existingDeadline = await getDisconnectDeadline(matchId, uid);
  if (existingDeadline && existingDeadline > Date.now()) return;

  const deadlineMs = Date.now() + RECONNECT_GRACE_MS;
  await setDisconnectDeadline(matchId, uid, deadlineMs);
  const opponent = match.players[slot === 0 ? 1 : 0];

  if (ioInstance && opponent?.user) {
    ioInstance.to(`user:${opponent.user}`).emit('match:opponent_disconnected', {
      matchId,
      reconnectDeadlineMs: deadlineMs,
    });
  }

  const timer = setTimeout(async () => {
    disconnectTimers.delete(key);
    // Verify across instances via Redis that user did not reconnect onto another server
    if (isRedisReady()) {
      const stillDisconnected = await getDisconnectDeadline(matchId, uid);
      if (!stillDisconnected) return;
      await clearDisconnectDeadline(matchId, uid);
    }
    const opponentSlot = slot === 0 ? 1 : 0;
    finishMatch(matchId, opponentSlot, 'forfeit').catch((err) =>
      logger.error({ err: err.message, matchId }, 'Forfeit timer error')
    );
  }, RECONNECT_GRACE_MS);

  disconnectTimers.set(key, { timer, deadlineMs });
}

export async function handleUserReconnect(userId, socket) {
  const uid = String(userId);
  const match = await getActiveMatchForUser(uid);
  if (!match) return null;

  const matchId = String(match._id);
  socket.join(`match:${matchId}`);

  const key = `${matchId}:${uid}`;
  const pending = disconnectTimers.get(key);
  const redisDeadline = await getDisconnectDeadline(matchId, uid);

  if (pending || redisDeadline) {
    if (pending) {
      clearTimeout(pending.timer);
      disconnectTimers.delete(key);
    }
    await clearDisconnectDeadline(matchId, uid);

    const slot = getParticipantSlot(match, uid);
    const opponent = match.players[slot === 0 ? 1 : 0];
    if (ioInstance && opponent?.user) {
      ioInstance.to(`user:${opponent.user}`).emit('match:opponent_reconnected', {
        matchId,
      });
    }
  }

  return match;
}

export async function voidMatchDueToJudgeOutage(matchId, reason = 'judge-outage') {
  const id = String(matchId);
  if (finishingLocks.has(id)) return null;
  finishingLocks.add(id);

  try {
    const existing = await Match.findOneAndUpdate(
      { _id: id, status: { $in: ['waiting', 'active'] } },
      {
        $set: {
          status: 'voided',
          winner: null,
          winnerSlot: null,
          resultReason: reason,
          flagReason: reason === 'judge-outage' ? 'Voided due to judge outage (no rating penalty)' : 'Voided on server recovery',
        },
      },
      { new: true }
    );
    if (!existing) return null;

    clearAllTimersForMatch(id);
    const { state: liveState, antiCheatEvents: batchedAc } = await consumeLiveMatchForFlush(id);
    await clearLiveStateFromRedis(id);

    if (liveState && validateLiveMatchState(liveState, existing)) {
      existing.players = liveState.players;
      existing.firstBloodSlot = liveState.firstBloodSlot ?? existing.firstBloodSlot;
      if (liveState.submissions?.length) existing.submissions = liveState.submissions;
    }
    if (batchedAc?.length) {
      existing.antiCheatEvents = batchedAc;
    }
    existing.players[0].ratingAfter = existing.players[0].ratingBefore;
    existing.players[1].ratingAfter = existing.players[1].ratingBefore;
    await existing.save();

    const orderedProblems = await fetchOrderedProblemMeta(existing.problems);
    const payload = buildResultPayload(existing, orderedProblems);
    if (ioInstance) {
      ioInstance.to(`match:${id}`).emit('match:end', payload);
      for (const p of existing.players) {
        if (p.user) ioInstance.to(`user:${p.user}`).emit('match:end', payload);
      }
    }
    return existing;
  } finally {
    finishingLocks.delete(id);
  }
}

export async function recoverActiveMatchesOnBoot() {
  const orphaned = await Match.find({
    status: { $in: ['waiting', 'active', 'finishing'] },
  });

  if (orphaned.length === 0) return { recovered: 0, voided: 0, finished: 0 };

  let recovered = 0;
  let voided = 0;
  let finished = 0;

  for (const m of orphaned) {
    const id = String(m._id);
    try {
      if (m.status === 'finishing') {
        m.status = m.ratingApplied ? 'finished' : 'voided';
        if (!m.ratingApplied) {
          m.resultReason = 'server-restart';
          m.players[0].ratingAfter = m.players[0].ratingBefore;
          m.players[1].ratingAfter = m.players[1].ratingBefore;
        }
        await m.save();
        voided += 1;
        continue;
      }

      if (m.status === 'waiting') {
        const ageMs = Date.now() - (m.createdAt ? m.createdAt.getTime() : Date.now());
        if (ageMs > 120000) {
          await voidMatchDueToJudgeOutage(id, 'server-restart');
          voided += 1;
        } else {
          await activateMatch(id);
          recovered += 1;
        }
        continue;
      }

      const existingLive = await getLiveMatchState(id);
      if (!validateLiveMatchState(existingLive, m)) {
        logger.warn(
          { matchId: id, hasLive: Boolean(existingLive) },
          'Missing or partial Redis live match state on boot; voiding safely with no rating change'
        );
        await voidMatchDueToJudgeOutage(id, 'server-restart');
        voided += 1;
        continue;
      }

      const endsMs = m.endsAt ? m.endsAt.getTime() : 0;
      const remainingMs = endsMs - Date.now();
      if (remainingMs <= 0) {
        await finishMatch(id, null, 'timeout');
        finished += 1;
      } else {
        const timer = setTimeout(() => {
          finishMatch(id, null, 'timeout').catch((err) =>
            logger.error({ err: err.message, matchId: id }, 'Recovered match timeout error')
          );
        }, remainingMs);
        timer.unref?.();
        endMatchTimers.set(id, timer);
        await syncLiveStateToRedis(m);
        recovered += 1;
      }
    } catch (err) {
      logger.error({ err: err.message, matchId: id }, 'Failed recovering match on boot');
    }
  }

  logger.info({ recovered, voided, finished }, 'Match boot recovery completed');
  return { recovered, voided, finished };
}

export async function finishAllActiveMatchesOnShutdown() {
  const activeMatches = await Match.find({
    status: { $in: ['waiting', 'active'] },
  }).select('_id status');

  for (const m of activeMatches) {
    try {
      await voidMatchDueToJudgeOutage(m._id, 'server-restart');
    } catch (err) {
      logger.error({ err: err.message, matchId: m._id }, 'Shutdown match void error');
    }
  }
}
