import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  addDaysToDateKey,
  DAY_MS,
  getISTDateKey,
  getISTDayBounds,
  getISTWeekday,
  getSecondsUntilISTMidnight,
} from '../../config/istTime.js';
import { DAILY_DIFFICULTY_SCHEDULE, DAILY_WRONG_PENALTY_MS } from '../../config/daily.js';
import { requireAdmin } from '../middleware/auth.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyAuditLog from '../models/DailyAuditLog.js';
import DailyChallenge from '../models/DailyChallenge.js';
import DailyLock from '../models/DailyLock.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';
import adminDailyRouter from '../routes/adminDaily.js';
import dailyRouter from '../routes/daily.js';
import {
  awardDailySolveRewards,
  computeNextDailyStreak,
  computeRankingTimeMs,
  ensureDailyForDate,
  runDailyRollover,
  sortDailyLeaderboardAttempts,
} from '../services/dailyService.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

// ============================================================================
// 1. IST TIME MODEL BOUNDARY TESTS
// ============================================================================
test('IST boundary: 23:59:59 IST vs 00:00:00 IST resolves exact IST dates', () => {
  // 2026-12-18 23:59:59.999 IST === 2026-12-18T18:29:59.999Z
  const beforeMidnight = new Date('2026-12-18T18:29:59.999Z');
  // 2026-12-19 00:00:00.000 IST === 2026-12-18T18:30:00.000Z
  const atMidnight = new Date('2026-12-18T18:30:00.000Z');

  assert.equal(getISTDateKey(beforeMidnight), '2026-12-18');
  assert.equal(getISTDateKey(atMidnight), '2026-12-19');
  assert.equal(getSecondsUntilISTMidnight(beforeMidnight), 1);
  assert.equal(getSecondsUntilISTMidnight(atMidnight), 86400);
});

test('IST offset stays fixed +05:30 regardless of local TZ or DST seasons', () => {
  const prevTz = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    // Summer DST date in NY (EDT UTC-4) and Winter EST (UTC-5)
    const julyInstant = new Date('2026-07-15T18:30:00.000Z'); // 00:00:00 IST July 16
    const janInstant = new Date('2026-01-15T18:30:00.000Z');  // 00:00:00 IST Jan 16
    assert.equal(getISTDateKey(julyInstant), '2026-07-16');
    assert.equal(getISTDateKey(janInstant), '2026-01-16');

    for (const dk of ['2026-07-16', '2026-01-16', '2024-02-29']) {
      const bounds = getISTDayBounds(dk);
      assert.equal(bounds.endMs - bounds.startMs + 1, DAY_MS);
    }
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
});

// ============================================================================
// 2. STREAK LOGIC (CONSECUTIVE, GAP, FREEZE, SAME-DAY, EARN CAP)
// ============================================================================
test('Daily streak: consecutive, same-day, freeze save, gap reset, and max-2 freeze earn', () => {
  // First solve
  let s = computeNextDailyStreak({ dailyStreak: {}, dateKey: '2026-12-10' });
  assert.equal(s.dailyStreak.current, 1);
  assert.equal(s.dailyStreak.best, 1);

  // Same-day re-solve does nothing
  const sameDay = computeNextDailyStreak({ dailyStreak: s.dailyStreak, dateKey: '2026-12-10' });
  assert.equal(sameDay.sameDay, true);
  assert.equal(sameDay.dailyStreak.current, 1);

  // Consecutive days 2..7 earn 1 freeze on day 7
  let cur = s.dailyStreak;
  for (let d = 11; d <= 16; d += 1) {
    const res = computeNextDailyStreak({ dailyStreak: cur, dateKey: `2026-12-${d}` });
    cur = res.dailyStreak;
  }
  assert.equal(cur.current, 7);
  assert.equal(cur.freezes, 1);

  // Miss Dec 17 -> solve Dec 18 -> freeze automatically consumed to save streak!
  const saved = computeNextDailyStreak({ dailyStreak: cur, dateKey: '2026-12-18' });
  assert.equal(saved.freezeUsed, true);
  assert.equal(saved.freezeUsedDateKey, '2026-12-17');
  assert.equal(saved.dailyStreak.current, 8);
  assert.equal(saved.dailyStreak.freezes, 0);
  assert.deepEqual(saved.dailyStreak.frozenDateKeys, ['2026-12-17']);

  // Gap of 2+ missed days (solve Dec 21 after Dec 18) resets to 1 (even with freezes)
  const reset = computeNextDailyStreak({
    dailyStreak: { ...saved.dailyStreak, freezes: 2 },
    dateKey: '2026-12-21',
  });
  assert.equal(reset.freezeUsed, false);
  assert.equal(reset.dailyStreak.current, 1);
  assert.equal(reset.dailyStreak.best, 8);

  // Freeze earning capped at 2
  const capped = computeNextDailyStreak({
    dailyStreak: { current: 13, best: 13, lastSolvedDateKey: '2026-12-20', freezes: 2 },
    dateKey: '2026-12-21',
  });
  assert.equal(capped.dailyStreak.current, 14);
  assert.equal(capped.dailyStreak.freezes, 2);
  assert.equal(capped.freezeEarned, false);
});

// ============================================================================
// 3. REWARD IDEMPOTENCY
// ============================================================================
test('Reward idempotency: atomic claim ensures XP and streak apply once per user per day', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const attemptId = new mongoose.Types.ObjectId();
  const fakeUser = {
    _id: userId,
    xp: 100,
    totalDailySolved: 0,
    dailyStreak: { current: 0, best: 0, lastSolvedDateKey: '', freezes: 0, frozenDateKeys: [] },
    classStats: { striker: 0 },
    badges: [],
    dailyMissions: { missions: [] },
    save: async () => fakeUser,
  };

  let claimCount = 0;
  t.mock.method(DailyAttempt, 'findOneAndUpdate', async () => {
    claimCount += 1;
    // Only the first call claims rewardGranted: true
    return claimCount === 1 ? { _id: attemptId } : null;
  });
  t.mock.method(DailyAttempt, 'updateOne', async () => ({ acknowledged: true }));
  t.mock.method(User, 'findById', async () => fakeUser);

  const sampleProblem = { difficulty: 'medium', topics: ['arrays'] };

  const first = await awardDailySolveRewards({
    userId,
    attemptId,
    dateKey: '2026-12-18',
    problem: sampleProblem,
    wrongSubmissions: 0,
  });
  const second = await awardDailySolveRewards({
    userId,
    attemptId,
    dateKey: '2026-12-18',
    problem: sampleProblem,
    wrongSubmissions: 0,
  });

  assert.equal(first.alreadyGranted, false);
  assert.equal(first.xpEarned, 90);
  assert.ok(first.newBadges.includes('daily-starter'));
  assert.ok(first.newBadges.includes('perfect-day'));

  assert.equal(second.alreadyGranted, true);
  assert.equal(second.xpEarned, 0);
  assert.equal(fakeUser.xp, 190);
  assert.equal(fakeUser.totalDailySolved, 1);
});

// ============================================================================
// 4. PENALTY & LEADERBOARD RANKING ORDER
// ============================================================================
test('Ranking time adds 30s penalty per wrong submission and sorts by time, wrong count, solvedAt', () => {
  const start = new Date('2026-12-18T10:00:00.000Z');
  const solveFastWithPenalty = new Date('2026-12-18T10:01:00.000Z'); // 60s raw + 2*30s = 120s
  const solveCleanLater = new Date('2026-12-18T10:02:00.000Z');     // 120s raw + 0*30s = 120s
  const solveFasterOverall = new Date('2026-12-18T10:01:40.000Z');  // 100s raw + 0*30s = 100s

  const r1 = computeRankingTimeMs({ startedAt: start, solvedAt: solveFastWithPenalty, wrongSubmissions: 2 });
  const r2 = computeRankingTimeMs({ startedAt: start, solvedAt: solveCleanLater, wrongSubmissions: 0 });
  const r3 = computeRankingTimeMs({ startedAt: start, solvedAt: solveFasterOverall, wrongSubmissions: 0 });

  assert.equal(r1.rawDurationMs, 60_000);
  assert.equal(r1.solveTimeMs, 60_000 + 2 * DAILY_WRONG_PENALTY_MS); // 120_000
  assert.equal(r2.solveTimeMs, 120_000);
  assert.equal(r3.solveTimeMs, 100_000);

  const ranked = sortDailyLeaderboardAttempts([
    { user: 'penalty_user', solveTimeMs: r1.solveTimeMs, wrongSubmissions: 2, solvedAt: solveFastWithPenalty },
    { user: 'clean_tie', solveTimeMs: r2.solveTimeMs, wrongSubmissions: 0, solvedAt: solveCleanLater },
    { user: 'winner', solveTimeMs: r3.solveTimeMs, wrongSubmissions: 0, solvedAt: solveFasterOverall },
  ]);

  assert.deepEqual(
    ranked.map((r) => r.user),
    ['winner', 'clean_tie', 'penalty_user']
  );
});

// ============================================================================
// 5. EMPTY-QUEUE FALLBACK & CRON IDEMPOTENCY / LOCK / RESTART CATCH-UP
// ============================================================================
test('Empty-queue fallback auto-picks matching rotating difficulty and avoids 60-day repeats', async (t) => {
  // 2026-12-18 is Friday -> rotating difficulty is 'hard'
  const fridayKey = '2026-12-18';
  assert.equal(DAILY_DIFFICULTY_SCHEDULE[getISTWeekday(fridayKey)], 'hard');

  const usedHardId = new mongoose.Types.ObjectId();
  const unusedHardId = new mongoose.Types.ObjectId();

  t.mock.method(DailyChallenge, 'findOne', async () => null);
  t.mock.method(DailyChallenge, 'find', () => ({
    select: () => ({
      lean: async () => [{ problem: usedHardId }],
    }),
  }));

  let capturedProblemFilter = null;
  t.mock.method(Problem, 'find', (filter) => {
    capturedProblemFilter = filter;
    return {
      sort: () => ({
        lean: async () => [
          { _id: unusedHardId, number: 99, title: 'Grid Shortest Hop', difficulty: 'hard' },
        ],
      }),
    };
  });

  let createdChallenge = null;
  t.mock.method(DailyChallenge, 'create', async (doc) => {
    createdChallenge = { ...doc, _id: new mongoose.Types.ObjectId() };
    return createdChallenge;
  });

  const auditLogs = [];
  t.mock.method(DailyAuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });

  const fakeAdmin = { notifications: [], save: async () => {} };
  t.mock.method(User, 'find', async () => [fakeAdmin]);

  const nowFridayIst = new Date('2026-12-18T06:00:00.000Z'); // 11:30 IST
  const result = await ensureDailyForDate(fridayKey, { now: nowFridayIst });

  assert.equal(result.autoFilled, true);
  assert.equal(createdChallenge.source, 'auto');
  assert.equal(createdChallenge.status, 'live');
  assert.equal(String(createdChallenge.problem), String(unusedHardId));
  assert.equal(capturedProblemFilter.difficulty, 'hard');
  assert.equal(auditLogs.length, 1);
  assert.equal(auditLogs[0].action, 'auto_fill');
  assert.equal(fakeAdmin.notifications.length, 1);
  assert.equal(fakeAdmin.notifications[0].type, 'queue_empty_warning');
});

test('Cron idempotency: repeated rollover / startup catch-up at 00:03 IST runs safely twice', async (t) => {
  const todayKey = '2026-12-19';
  const yesterdayKey = '2026-12-18';
  const todayProbId = new mongoose.Types.ObjectId();

  let yesterdayFinalizedAt = null;
  let yesterdayStatus = 'live';
  const yesterdayDoc = {
    _id: new mongoose.Types.ObjectId(),
    dateKey: yesterdayKey,
    status: yesterdayStatus,
    get finalizedAt() {
      return yesterdayFinalizedAt;
    },
    set finalizedAt(v) {
      yesterdayFinalizedAt = v;
    },
    save: async function () {
      yesterdayStatus = this.status;
    },
  };

  let todayDoc = {
    _id: new mongoose.Types.ObjectId(),
    dateKey: todayKey,
    problem: todayProbId,
    source: 'admin',
    status: 'scheduled',
    save: async function () {},
  };

  let lockHeld = false;
  t.mock.method(DailyLock, 'create', async () => {
    if (lockHeld) {
      const e = new Error('dup');
      e.code = 11000;
      throw e;
    }
    lockHeld = true;
    return { jobKey: `rollover:${todayKey}` };
  });
  t.mock.method(DailyLock, 'deleteOne', async () => {
    lockHeld = false;
  });

  t.mock.method(DailyChallenge, 'find', () => ({
    select: () => ({
      lean: async () => (yesterdayFinalizedAt ? [] : [{ dateKey: yesterdayKey }]),
    }),
  }));

  t.mock.method(DailyChallenge, 'findOne', async ({ dateKey }) => {
    if (dateKey === yesterdayKey) return yesterdayDoc;
    if (dateKey === todayKey) return todayDoc;
    return null;
  });

  t.mock.method(Problem, 'findById', () => ({
    select: () => ({
      lean: async () => ({
        _id: todayProbId,
        status: 'published',
        isActive: true,
        title: 'Today Challenge Prob',
      }),
    }),
  }));

  let top10AwardCalls = 0;
  const solverUserId = new mongoose.Types.ObjectId();
  const attemptId = new mongoose.Types.ObjectId();

  t.mock.method(DailyAttempt, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(DailyAttempt, 'find', () => ({
    lean: async () => [
      {
        _id: attemptId,
        user: solverUserId,
        solveTimeMs: 42000,
        wrongSubmissions: 0,
        solvedAt: new Date('2026-12-18T10:00:00.000Z'),
      },
    ],
  }));
  t.mock.method(DailyAttempt, 'updateOne', async () => ({ acknowledged: true }));
  t.mock.method(DailyAttempt, 'findOneAndUpdate', async () => {
    if (top10AwardCalls > 0) return null;
    top10AwardCalls += 1;
    return { _id: attemptId };
  });

  const solverUser = { xp: 50, badges: [], save: async () => {} };
  t.mock.method(User, 'findById', async () => solverUser);

  // Restart at 00:03 IST
  const restart0003 = new Date('2026-12-18T18:33:00.000Z');
  const firstRun = await runDailyRollover({ now: restart0003, useLock: true });
  const secondRun = await runDailyRollover({ now: restart0003, useLock: true });

  assert.equal(firstRun.todayKey, todayKey);
  assert.deepEqual(firstRun.finalizedKeys, [yesterdayKey]);
  assert.equal(todayDoc.status, 'live');
  assert.equal(yesterdayDoc.status, 'ended');
  assert.equal(solverUser.xp, 100); // +50 Top-10 bonus awarded once
  assert.ok(solverUser.badges.some((b) => b.id === 'speed-demon'));

  // Second run sees yesterday already finalized and today already live -> zero duplicate grants
  assert.deepEqual(secondRun.finalizedKeys, []);
  assert.equal(solverUser.xp, 100);
});

// ============================================================================
// 6. ADMIN AUTHORIZATION & POST-MIDNIGHT SUBMISSION REJECTION
// ============================================================================
test('Admin authorization: regular user receives 403 while admin proceeds', () => {
  let nextCalled = false;
  const userRes = createMockRes();
  requireAdmin({ user: { role: 'user' } }, userRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(userRes.statusCode, 403);
  assert.match(userRes.body.message, /Admin access required/i);

  const adminRes = createMockRes();
  requireAdmin({ user: { role: 'admin' } }, adminRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('Post-midnight submission for yesterday dateKey is rejected unless practiceAfterEnd=true', async () => {
  const submitLayer = dailyRouter.stack.find(
    (l) => l.route?.path === '/submit' && l.route.methods.post
  );
  assert.ok(submitLayer);
  const submitHandler = submitLayer.route.stack[submitLayer.route.stack.length - 1].handle;

  const yesterdayKey = addDaysToDateKey(getISTDateKey(new Date()), -1);
  const res = createMockRes();
  await submitHandler(
    {
      user: { _id: new mongoose.Types.ObjectId() },
      body: {
        language: 'javascript',
        code: 'var x = function() { return 1; };',
        dateKey: yesterdayKey,
        practiceAfterEnd: false,
      },
    },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.dayEnded, true);
  assert.match(res.body.message, /23:59:59 IST/);
});

test('Admin queue route rejects modification of today or past locked dates', async () => {
  const deleteLayer = adminDailyRouter.stack.find(
    (l) => l.route?.path === '/:dateKey' && l.route.methods.delete
  );
  assert.ok(deleteLayer);
  const deleteHandler = deleteLayer.route.stack[deleteLayer.route.stack.length - 1].handle;

  const todayKey = getISTDateKey(new Date());
  const res = createMockRes();
  await deleteHandler({ params: { dateKey: todayKey }, user: { _id: new mongoose.Types.ObjectId() } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /locked/i);
});
