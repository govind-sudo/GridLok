import test from 'node:test';
import assert from 'node:assert/strict';
import {
  csrfProtection,
  stripMongoOperators,
} from '../middleware/security.js';
import { evaluateCases } from '../services/judge.js';
import {
  JudgeBusyError,
  JudgeCircuitOpenError,
  judgeOrchestrator,
  PRIORITY_MAP,
} from '../services/judgeQueue.js';
import { sanitizeProblemForMatch } from '../services/matchManager.js';
import { sanitizeDailyProblemForPlayer } from '../services/dailyService.js';
import { validateUsernameRules } from '../services/profanity.js';
import {
  generateTotpCode,
  generateTotpSecret,
  verifyTotpToken,
} from '../services/totp.js';
import {
  clearMemoryEmailOutbox,
  getMemoryEmailOutbox,
  sendTemplatedEmail,
} from '../services/emailService.js';
import {
  bcryptPool,
  getBcryptCostFromHash,
  getTargetBcryptCost,
} from '../services/bcryptPool.js';
import { getMongoOpsMetrics } from '../services/db.js';
import {
  appendLiveAntiCheatEvent,
  consumeLiveMatchForFlush,
  getLiveAntiCheatEvents,
  initLiveMatchState,
  mutateLiveMatchState,
} from '../services/matchStateStore.js';

const SECRET_PROBLEM = {
  _id: '65f000000000000000000001',
  title: 'Secret Test Problem',
  slug: 'secret-test-problem',
  difficulty: 'medium',
  points: 2,
  description: 'Return x + 1',
  constraints: '1 <= x <= 100',
  examples: [{ input: 'x = 1', output: '2', explanation: '1+1=2' }],
  topics: ['math'],
  functionName: 'solve',
  params: [{ name: 'x', type: 'int' }],
  returnType: 'int',
  compareMode: 'exact',
  starterCode: { javascript: 'function solve(x) {}' },
  referenceSolution: 'TOP_SECRET_REFERENCE_SOLUTION_STRING',
  bruteForceSolution: 'TOP_SECRET_BRUTE_FORCE_STRING',
  testCases: [
    { input: { x: 1 }, expected: 2, isHidden: false },
    { input: { x: 99999 }, expected: 100000, isHidden: true },
  ],
};

test('API leak scan: match and daily serializers never expose hidden tests or reference solutions', () => {
  const matchView = JSON.stringify(sanitizeProblemForMatch(SECRET_PROBLEM));
  const dailyView = JSON.stringify(sanitizeDailyProblemForPlayer(SECRET_PROBLEM));

  for (const payload of [matchView, dailyView]) {
    assert.equal(payload.includes('TOP_SECRET_REFERENCE_SOLUTION_STRING'), false);
    assert.equal(payload.includes('TOP_SECRET_BRUTE_FORCE_STRING'), false);
    assert.equal(payload.includes('99999'), false);
    assert.equal(payload.includes('100000'), false);
    assert.equal(payload.includes('1'), true); // visible example input stays intact
  }
});

test('API leak scan: evaluateCases omits hidden test inputs and expected outputs', async () => {
  const fakeRunner = async () => ({
    status: { id: 3 },
    stdout: Buffer.from(
      '__GL_CASE__' + JSON.stringify({ index: 0, ok: true, output: 2, stdout: '', runtimeMs: 1 }) + '\n' +
      '__GL_CASE__' + JSON.stringify({ index: 1, ok: true, output: 999, stdout: '', runtimeMs: 2 })
    ).toString('base64'),
  });

  const res = await evaluateCases(
    SECRET_PROBLEM,
    'var solve = (x) => 2;',
    'javascript',
    SECRET_PROBLEM.testCases,
    { runner: fakeRunner }
  );

  const hiddenOut = JSON.stringify(res.cases[1]);
  assert.equal(res.cases[1].isHidden, true);
  assert.equal(res.cases[1].passed, false);
  assert.equal(hiddenOut.includes('99999'), false);
  assert.equal(hiddenOut.includes('100000'), false);
  assert.equal(res.cases[1].input, undefined);
  assert.equal(res.cases[1].expected, undefined);
});

test('Security: NoSQL operator sanitizer recursively strips $ operators and dotted keys', () => {
  const dirty = {
    email: { $ne: null },
    $where: 'sleep(1000)',
    nested: { 'user.role': 'admin', okField: 'safe' },
    arr: [{ $gt: '' }, 'clean'],
  };
  const clean = stripMongoOperators(dirty);

  assert.equal('$where' in clean, false);
  assert.equal('$ne' in clean.email, false);
  assert.equal('user.role' in clean.nested, false);
  assert.equal(clean.nested.okField, 'safe');
  assert.equal('$gt' in clean.arr[0], false);
  assert.equal(clean.arr[1], 'clean');
});

test('Security: CSRF middleware blocks cookie-authenticated POST without matching token', () => {
  let blockedStatus = 0;
  const fakeReq = {
    method: 'POST',
    path: '/problems/123/submit',
    cookies: { gridlok_access: 'jwt', gridlok_csrf: 'good-token' },
    headers: { 'x-csrf-token': 'bad-token' },
  };
  const fakeRes = {
    status(code) {
      blockedStatus = code;
      return this;
    },
    json(body) {
      return body;
    },
  };
  let nextCalled = false;
  csrfProtection(fakeReq, fakeRes, () => {
    nextCalled = true;
  });

  assert.equal(blockedStatus, 403);
  assert.equal(nextCalled, false);

  // Valid matching double-submit token passes
  fakeReq.headers['x-csrf-token'] = 'good-token';
  csrfProtection(fakeReq, fakeRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('Account safety: profanity filter, username rules, and TOTP 2FA verification', () => {
  assert.ok(validateUsernameRules('ab'));
  assert.ok(validateUsernameRules('admin'));
  assert.ok(validateUsernameRules('sh1thead_99'));
  assert.equal(validateUsernameRules('cyber_knight'), null);

  const secret = generateTotpSecret();
  const code = generateTotpCode(secret);
  assert.equal(code.length, 6);
  assert.equal(verifyTotpToken(secret, code), true);
  assert.equal(verifyTotpToken(secret, '000000') && code !== '000000', false);
});

test('Email template & queue: renders dark HTML verification template cleanly to outbox', async () => {
  clearMemoryEmailOutbox();
  await sendTemplatedEmail({
    to: 'tester@example.com',
    subject: 'Verify your GridLok account',
    title: 'Confirm Email',
    username: 'tester',
    bodyHtml: '<p>Verify your email to unlock ranked queues.</p>',
    ctaLabel: 'Verify Email',
    ctaUrl: 'https://gridlok.test/verify?token=abc',
  });
  const outbox = getMemoryEmailOutbox();
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].html.includes('GRIDLOK'), true);
  assert.equal(outbox[0].html.includes('https://gridlok.test/verify?token=abc'), true);
});

test('Judge queue: priorities (match > daily > practice), concurrency-1/user, and circuit breaker', async () => {
  assert.ok(PRIORITY_MAP.match < PRIORITY_MAP.daily);
  assert.ok(PRIORITY_MAP.daily < PRIORITY_MAP.practice);

  // Per-user concurrency of 1 rejects parallel job from same user
  let releaseFirst;
  const firstPromise = judgeOrchestrator.enqueue({
    userId: 'user-conc-test',
    source: 'practice',
    taskFn: () => new Promise((resolve) => { releaseFirst = resolve; }),
  });

  await assert.rejects(
    judgeOrchestrator.enqueue({
      userId: 'user-conc-test',
      source: 'practice',
      taskFn: async () => 'should-not-run',
    }),
    JudgeBusyError
  );
  releaseFirst('done');
  assert.equal(await firstPromise, 'done');

  // Circuit breaker trips on consecutive infra errors, ignoring user errors
  const userErr = new Error('Code > 64KB');
  userErr.isUserError = true;
  await assert.rejects(
    judgeOrchestrator.enqueue({
      userId: 'user-cb-1',
      source: 'practice',
      taskFn: async () => { throw userErr; },
    })
  );
  assert.equal(judgeOrchestrator.isCircuitOpen(), false);

  for (let i = 0; i < judgeOrchestrator.failureThreshold; i += 1) {
    await assert.rejects(
      judgeOrchestrator.enqueue({
        userId: `user-cb-err-${i}`,
        source: 'match',
        taskFn: async () => { throw new Error('ECONNREFUSED'); },
      })
    );
  }
  assert.equal(judgeOrchestrator.isCircuitOpen(), true);
  await assert.rejects(
    judgeOrchestrator.enqueue({
      userId: 'user-blocked',
      source: 'match',
      taskFn: async () => 'ok',
    }),
    JudgeCircuitOpenError
  );

  // Reset breaker state for clean subsequent runs
  judgeOrchestrator.consecutiveFailures = 0;
  judgeOrchestrator.circuitState = 'CLOSED';
});

test('Login CPU tuning & Redis/memory live match anti-cheat batching', async () => {
  assert.equal(getTargetBcryptCost(), Number(process.env.BCRYPT_COST || 11));
  assert.equal(getBcryptCostFromHash('$2b$12$abcdefghijabcdefghijau123456789012345678901234567890'), 12);
  assert.ok(bcryptPool.maxConcurrency >= 1);

  const ops = getMongoOpsMetrics();
  assert.equal(typeof ops.opsPerSec, 'number');
  assert.equal(ops.budgetPerSec, Number(process.env.OPS_BUDGET || 100));

  const fakeMatch = {
    _id: 'match_batch_test_1',
    status: 'active',
    timeControl: 'blitz',
    isRated: true,
    startedAt: new Date(Date.now() - 5000),
    endsAt: new Date(Date.now() + 295000),
    problems: ['p1'],
    players: [
      { user: 'u1', username: 'alpha', score: 0, solvedProblems: [], wrongSubmissions: 0 },
      { user: 'u2', username: 'bravo', score: 0, solvedProblems: [], wrongSubmissions: 0 },
    ],
  };

  await initLiveMatchState(fakeMatch);
  await appendLiveAntiCheatEvent('match_batch_test_1', { user: 'u1', type: 'tab_switch', durationMs: 900 });
  await appendLiveAntiCheatEvent('match_batch_test_1', { user: 'u1', type: 'large_paste', length: 320 });
  await mutateLiveMatchState('match_batch_test_1', (live) => {
    live.players[0].score += 1;
    live.players[0].solvedProblems.push({ problem: 'p1', solvedAtMs: 4200 });
  });

  const ac = await getLiveAntiCheatEvents('match_batch_test_1');
  assert.equal(ac.length, 2);

  const flushed = await consumeLiveMatchForFlush('match_batch_test_1');
  assert.equal(flushed.state.players[0].score, 1);
  assert.equal(flushed.antiCheatEvents.length, 2);
});
