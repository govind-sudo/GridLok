import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { addDaysToDateKey, getISTDateKey, getISTWeekday } from '../../config/istTime.js';
import { DAILY_DIFFICULTY_SCHEDULE } from '../../config/daily.js';
import { requireAdmin } from '../middleware/auth.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyAuditLog from '../models/DailyAuditLog.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import ProblemAuditLog from '../models/ProblemAuditLog.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import adminDailyRouter from '../routes/adminDaily.js';
import adminProblemsRouter from '../routes/adminProblems.js';
import { ensureDailyForDate } from '../services/dailyService.js';
import {
  computeQualityWarnings,
  computeSelfTestSignatureHash,
  normalizeAndValidateProblemPayload,
  runProblemSelfTest,
} from '../services/problemAdminService.js';

function createMockRes() {
  return {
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
}

function getRouteHandler(router, method, path) {
  const layer = router.stack.find(
    (l) => l.route?.path === path && l.route.methods[method.toLowerCase()]
  );
  assert.ok(layer, `Expected route ${method} ${path}`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

const VALID_SAMPLE_PAYLOAD = {
  title: 'Grid Sum Telemetry',
  slug: 'grid-sum-telemetry',
  difficulty: 'easy',
  rating: 950,
  class: 'striker',
  topics: ['arrays'],
  timeControls: ['blitz', 'rapid'],
  description:
    'Given an integer telemetry array nums across active sector nodes, compute and return their total signal weight.',
  constraints: ['0 <= nums.length <= 10^4'],
  examples: [
    { input: 'nums = [1, 2]', output: '3', explanation: '1 + 2 = 3.' },
    { input: 'nums = []', output: '0', explanation: 'Empty array sums to 0.' },
  ],
  functionName: 'gridSum',
  params: [{ name: 'nums', type: 'int[]' }],
  returnType: 'int',
  compareMode: 'exact',
  referenceLanguage: 'python',
  referenceSolution: 'class Solution:\n    def gridSum(self, nums):\n        return sum(nums)',
  testCases: [
    { input: { nums: [1, 2] }, expected: 3, isHidden: false },
    { input: { nums: [] }, expected: 0, isHidden: false },
    { input: { nums: [5] }, expected: 5, isHidden: false },
    { input: { nums: [2, 2] }, expected: 4, isHidden: false },
    { input: { nums: [10, 20] }, expected: 30, isHidden: true },
    { input: { nums: [-1, 1] }, expected: 0, isHidden: true },
    { input: { nums: [100] }, expected: 100, isHidden: true },
    { input: { nums: Array.from({ length: 120 }, () => 1) }, expected: 120, isHidden: true },
  ],
};

// ============================================================================
// 1. ADMIN AUTHORIZATION (403 FOR REGULAR USERS)
// ============================================================================
test('Admin-only authorization returns 403 for regular user and proceeds for admin', () => {
  let allowed = false;
  const userRes = createMockRes();
  requireAdmin({ user: { role: 'user' } }, userRes, () => {
    allowed = true;
  });
  assert.equal(allowed, false);
  assert.equal(userRes.statusCode, 403);

  const adminRes = createMockRes();
  requireAdmin({ user: { role: 'admin' } }, adminRes, () => {
    allowed = true;
  });
  assert.equal(allowed, true);
});

// ============================================================================
// 2. QUALITY WARNINGS & VALIDATION
// ============================================================================
test('Quality warnings flag missing hidden ratio, edge cases, short description, and similar titles', () => {
  const weak = {
    ...VALID_SAMPLE_PAYLOAD,
    description: 'Too short.',
    rating: 100,
    testCases: [
      { input: { nums: [5, 6] }, expected: 11, isHidden: false },
      { input: { nums: [7, 8] }, expected: 15, isHidden: false },
    ],
  };

  const warnings = computeQualityWarnings(weak, [
    { _id: new mongoose.Types.ObjectId(), title: 'Grid Sum Telemetry', description: weak.description },
  ]);
  const codes = new Set(warnings.map((w) => w.code));
  assert.ok(codes.has('few_cases'));
  assert.ok(codes.has('low_hidden'));
  assert.ok(codes.has('no_edge_case'));
  assert.ok(codes.has('no_large_case'));
  assert.ok(codes.has('short_statement'));
  assert.ok(codes.has('missing_rating'));
  assert.ok(codes.has('similar_problem'));
});

test('Self-test detects brute-force mismatch on random fuzz inputs', async () => {
  const p = {
    ...VALID_SAMPLE_PAYLOAD,
    bruteForceLanguage: 'python',
    bruteForceSolution: 'class Solution:\n    def gridSum(self, nums):\n        return 999',
  };

  let callNum = 0;
  const mockEvaluator = async (_prob, _code, _lang, cases) => {
    callNum += 1;
    if (callNum === 1) {
      // Expected testCases pass for reference solution
      return {
        status: 'accepted',
        passed: true,
        passedCount: cases.length,
        totalCount: cases.length,
        runtimeMs: 5,
        compileError: '',
        cases: cases.map((c, idx) => ({
          index: idx,
          hasExpected: true,
          passed: true,
          status: 'passed',
          userOutput: c.expected,
          expected: c.expected,
        })),
      };
    }
    if (callNum === 2) {
      // Reference solution fuzz outputs
      return {
        status: 'ran',
        passed: false,
        cases: cases.map((c, idx) => ({
          index: idx,
          hasExpected: false,
          status: 'ran',
          userOutput: c.input.nums.reduce((a, b) => a + b, 0),
        })),
      };
    }
    // Brute-force diverges cleanly on fuzz
    return {
      status: 'ran',
      passed: false,
      cases: cases.map((_c, idx) => ({
        index: idx,
        hasExpected: false,
        status: 'ran',
        userOutput: 999,
      })),
    };
  };

  const res = await runProblemSelfTest(p, { judgeEvaluator: mockEvaluator });
  assert.equal(res.passed, false);
  assert.equal(res.status, 'fuzz_mismatch');
  assert.equal(res.fuzz.passed, false);
  assert.equal(res.fuzz.testedCount, 100);
});

// ============================================================================
// 3. ATOMIC PUBLISH + SCHEDULE & DATE CONFLICT RESOLUTION
// ============================================================================
test('Atomic Publish + Schedule: failed self-test aborts without publishing or scheduling', async (t) => {
  const publishHandler = getRouteHandler(adminProblemsRouter, 'post', '/:id/publish');
  const probId = new mongoose.Types.ObjectId();
  const futureDate = addDaysToDateKey(getISTDateKey(), 3);

  let savedCalled = false;
  let dailyCreated = false;
  const fakeProblem = {
    ...VALID_SAMPLE_PAYLOAD,
    _id: probId,
    status: 'draft',
    isActive: false,
    selfTestPassedAt: null,
    selfTestSignatureHash: '',
    revisions: [],
    toObject() {
      return { ...this };
    },
    save: async () => {
      savedCalled = true;
    },
  };

  t.mock.method(Problem, 'findById', () => ({
    select: async () => fakeProblem,
  }));
  t.mock.method(DailyChallenge, 'create', async () => {
    dailyCreated = true;
    return {};
  });

  // Simulate failing Judge0 inside evaluateCases by mocking global.fetch
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      status: { id: 6, description: 'Compilation Error' },
      compile_output: Buffer.from('SyntaxError: invalid syntax').toString('base64'),
    }),
  }));

  const req = {
    params: { id: String(probId) },
    body: { scheduleDateKey: futureDate },
    user: { _id: new mongoose.Types.ObjectId() },
  };
  const res = createMockRes();
  await publishHandler(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Nothing was published or scheduled/i);
  assert.equal(fakeProblem.status, 'draft');
  assert.equal(fakeProblem.isActive, false);
  assert.equal(dailyCreated, false);
  assert.equal(savedCalled, true); // Only stamped cleared selfTest fields, never published!
});

test('Publish + Schedule date conflict returns 409 before publishing and supports next_free', async (t) => {
  const publishHandler = getRouteHandler(adminProblemsRouter, 'post', '/:id/publish');
  const probId = new mongoose.Types.ObjectId();
  const conflictDate = addDaysToDateKey(getISTDateKey(), 2);
  const nextFreeDate = addDaysToDateKey(getISTDateKey(), 3);

  const fakeProblem = {
    ...VALID_SAMPLE_PAYLOAD,
    _id: probId,
    status: 'draft',
    isActive: false,
    selfTestPassedAt: new Date(),
    selfTestSignatureHash: computeSelfTestSignatureHash(VALID_SAMPLE_PAYLOAD),
    revisions: [],
    toObject() {
      return { ...this };
    },
    save: async () => {},
  };

  t.mock.method(Problem, 'findById', () => ({
    select: async () => fakeProblem,
  }));

  // conflict check & next free date lookup
  t.mock.method(DailyChallenge, 'findOne', (q) => {
    if (q.dateKey === conflictDate) {
      return {
        populate: () => ({
          lean: async () => ({
            _id: new mongoose.Types.ObjectId(),
            dateKey: conflictDate,
            status: 'scheduled',
            problem: { title: 'Existing Clash' },
          }),
        }),
      };
    }
    return {
      select: () => ({ lean: async () => null }),
    };
  });
  t.mock.method(DailyChallenge, 'find', () => ({
    select: () => ({
      lean: async () => [{ dateKey: conflictDate }, { dateKey: addDaysToDateKey(getISTDateKey(), 1) }],
    }),
  }));

  let createdDailyDate = null;
  t.mock.method(DailyChallenge, 'create', async (doc) => {
    createdDailyDate = doc.dateKey;
    return doc;
  });
  t.mock.method(DailyAuditLog, 'create', async () => ({}));
  t.mock.method(ProblemAuditLog, 'create', async () => ({}));

  // 1) No strategy -> 409 conflict without publishing
  const resConflict = createMockRes();
  await publishHandler(
    {
      params: { id: String(probId) },
      body: { scheduleDateKey: conflictDate },
      user: { _id: new mongoose.Types.ObjectId() },
    },
    resConflict
  );
  assert.equal(resConflict.statusCode, 409);
  assert.equal(resConflict.body.conflict, true);
  assert.equal(resConflict.body.nextFreeDateKey, nextFreeDate);
  assert.equal(fakeProblem.status, 'draft');

  // 2) conflictStrategy: 'next_free' -> publishes and schedules cleanly on nextFreeDate
  const resNextFree = createMockRes();
  await publishHandler(
    {
      params: { id: String(probId) },
      body: { scheduleDateKey: conflictDate, conflictStrategy: 'next_free' },
      user: { _id: new mongoose.Types.ObjectId() },
    },
    resNextFree
  );
  assert.equal(resNextFree.statusCode, 200);
  assert.equal(fakeProblem.status, 'published');
  assert.equal(fakeProblem.isActive, true);
  assert.equal(createdDailyDate, nextFreeDate);
});

// ============================================================================
// 4. DRAFT FALLBACK IN DAILY ROLLOVER
// ============================================================================
test('Unpublished draft cannot go live: ensureDailyForDate triggers auto-pick fallback', async (t) => {
  const todayKey = '2026-12-18'; // Friday (hard)
  const draftProbId = new mongoose.Types.ObjectId();
  const fallbackProbId = new mongoose.Types.ObjectId();

  const dailyDoc = {
    _id: new mongoose.Types.ObjectId(),
    dateKey: todayKey,
    problem: draftProbId,
    source: 'admin',
    status: 'scheduled',
    save: async () => {},
  };

  t.mock.method(DailyChallenge, 'findOne', async () => dailyDoc);
  t.mock.method(DailyChallenge, 'find', () => ({
    select: () => ({ lean: async () => [] }),
  }));
  t.mock.method(Problem, 'findById', () => ({
    select: () => ({
      lean: async () => ({ _id: draftProbId, status: 'draft', isActive: false, title: 'Draft Prob' }),
    }),
  }));
  t.mock.method(Problem, 'find', () => ({
    sort: () => ({
      lean: async () => [
        { _id: fallbackProbId, number: 50, title: 'Fallback Published Hard', difficulty: 'hard' },
      ],
    }),
  }));
  t.mock.method(DailyAuditLog, 'create', async () => ({}));
  t.mock.method(User, 'find', async () => []);

  const res = await ensureDailyForDate(todayKey, {
    now: new Date('2026-12-18T06:00:00.000Z'),
  });
  assert.equal(res.autoFilled, true);
  assert.equal(String(dailyDoc.problem), String(fallbackProbId));
  assert.equal(dailyDoc.source, 'auto');
});

// ============================================================================
// 5. BULK IMPORT VALIDATION & DIFF
// ============================================================================
test('Bulk import preview catches invalid types, duplicate slugs, past dailyDate, and computes diff', async (t) => {
  const previewHandler = getRouteHandler(adminProblemsRouter, 'post', '/bulk-import/preview');
  const todayKey = getISTDateKey();
  const pastDate = addDaysToDateKey(todayKey, -1);

  t.mock.method(Problem, 'find', () => ({
    select: () => ({
      lean: async () => [
        {
          ...VALID_SAMPLE_PAYLOAD,
          _id: new mongoose.Types.ObjectId(),
          rating: 900,
        },
      ],
    }),
  }));
  t.mock.method(DailyChallenge, 'find', () => ({
    populate: () => ({ lean: async () => [] }),
  }));

  const req = {
    body: {
      rows: [
        // Row 0: Valid upsert with changed rating + invalid past dailyDate
        { ...VALID_SAMPLE_PAYLOAD, rating: 1000, dailyDate: pastDate },
        // Row 1: Duplicate slug & wrong parameter value type
        {
          ...VALID_SAMPLE_PAYLOAD,
          testCases: [
            { input: { nums: 'not-an-array' }, expected: 0, isHidden: false },
          ],
        },
      ],
    },
  };
  const res = createMockRes();
  await previewHandler(req, res);

  assert.equal(res.statusCode, 200);
  const [row0, row1] = res.body.rows;
  assert.equal(row0.valid, false);
  assert.ok(row0.errors.some((e) => e.includes('must be after today')));
  assert.equal(row0.existsInDb, true);
  assert.ok(row0.diff.some((d) => d.field === 'rating'));

  assert.equal(row1.valid, false);
  assert.ok(row1.errors.some((e) => e.includes('Duplicate slug')));
  assert.ok(row1.errors.some((e) => e.includes('not a valid int[]')));
});

// ============================================================================
// 6. AUTO-FILL ROTATION & 60-DAY NO-REUSE RULE
// ============================================================================
test('Daily auto-fill preview matches weekday difficulty rotation and avoids 60-day reuse', async (t) => {
  const autofillPreviewHandler = getRouteHandler(adminDailyRouter, 'post', '/autofill/preview');
  const recentProblemId = new mongoose.Types.ObjectId();

  const pool = [
    { _id: recentProblemId, number: 1, title: 'Recent Easy', slug: 'recent-easy', difficulty: 'easy', rating: 900, status: 'published', isActive: true },
    { _id: new mongoose.Types.ObjectId(), number: 2, title: 'Fresh Easy', slug: 'fresh-easy', difficulty: 'easy', rating: 950, status: 'published', isActive: true },
    { _id: new mongoose.Types.ObjectId(), number: 3, title: 'Fresh Medium', slug: 'fresh-medium', difficulty: 'medium', rating: 1450, status: 'published', isActive: true },
    { _id: new mongoose.Types.ObjectId(), number: 4, title: 'Fresh Hard', slug: 'fresh-hard', difficulty: 'hard', rating: 2200, status: 'published', isActive: true },
  ];

  t.mock.method(DailyChallenge, 'find', (filter) => ({
    select: () => ({
      lean: async () => {
        if (filter.dateKey?.$lte && !filter.dateKey?.$gte) return [];
        // Existing recent challenge used recentProblemId
        return [{ dateKey: getISTDateKey(), problem: recentProblemId }];
      },
    }),
  }));

  t.mock.method(Problem, 'find', (filter) => ({
    sort: () => ({
      lean: async () =>
        pool.filter((p) => {
          if (filter.difficulty && p.difficulty !== filter.difficulty) return false;
          const excl = (filter._id?.$nin || []).map(String);
          return !excl.includes(String(p._id));
        }),
    }),
  }));

  const req = { body: { count: 7 } };
  const res = createMockRes();
  await autofillPreviewHandler(req, res);

  assert.equal(res.statusCode, 200);
  const assignments = res.body.assignments;
  assert.ok(assignments.length >= 1);
  // None of the picked problems should ever be recentProblemId
  assert.ok(assignments.every((a) => String(a.problem._id) !== String(recentProblemId)));
  // Every target difficulty matches DAILY_DIFFICULTY_SCHEDULE for that IST dateKey
  for (const row of assignments) {
    assert.equal(row.targetDifficulty, DAILY_DIFFICULTY_SCHEDULE[getISTWeekday(row.dateKey)]);
  }
});

// ============================================================================
// 7. BLOCKED TEST CASE EDIT ON LIVE DAILY & HARD-DELETE GUARD
// ============================================================================
test('Editing test cases of a live daily problem is blocked; used problems cannot be hard-deleted', async (t) => {
  const updateHandler = getRouteHandler(adminProblemsRouter, 'put', '/:id');
  const deleteHandler = getRouteHandler(adminProblemsRouter, 'delete', '/:id');
  const probId = new mongoose.Types.ObjectId();

  const existing = {
    ...VALID_SAMPLE_PAYLOAD,
    _id: probId,
    status: 'published',
    isActive: true,
    save: async () => {},
  };

  t.mock.method(Problem, 'findById', (id) => ({
    select: async () => (String(id) === String(probId) ? existing : null),
  }));
  t.mock.method(Problem, 'findOne', () => ({
    select: () => ({ lean: async () => null }),
  }));
  t.mock.method(DailyChallenge, 'findOne', () => ({
    select: () => ({
      lean: async () => ({ dateKey: getISTDateKey(), status: 'live' }),
    }),
  }));

  // Attempt to mutate testCases on a live daily challenge problem
  const modifiedCases = [...VALID_SAMPLE_PAYLOAD.testCases];
  modifiedCases[0] = { ...modifiedCases[0], expected: 999 };
  const editRes = createMockRes();
  await updateHandler(
    {
      params: { id: String(probId) },
      body: { ...VALID_SAMPLE_PAYLOAD, testCases: modifiedCases },
      user: { _id: new mongoose.Types.ObjectId() },
    },
    editRes
  );
  assert.equal(editRes.statusCode, 400);
  assert.match(editRes.body.message, /locked because this problem is used by live daily/i);

  // Attempt to hard-delete a problem used in matches/daily
  t.mock.method(Problem, 'findById', async () => existing);
  t.mock.method(Match, 'countDocuments', async () => 2);
  t.mock.method(DailyChallenge, 'countDocuments', async () => 1);
  t.mock.method(Submission, 'countDocuments', async () => 5);
  t.mock.method(DailyAttempt, 'countDocuments', async () => 1);
  t.mock.method(DailyChallenge, 'find', () => ({
    select: () => ({ lean: async () => [] }),
  }));

  const delRes = createMockRes();
  await deleteHandler({ params: { id: String(probId) }, user: { _id: new mongoose.Types.ObjectId() } }, delRes);
  assert.equal(delRes.statusCode, 400);
  assert.match(delRes.body.message, /Disable instead/i);
});
