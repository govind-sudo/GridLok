import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { evaluateCases, resolveRunCases } from '../services/judge.js';
import { handleMatchRun } from '../services/matchManager.js';
import problemsRouter from '../routes/problems.js';
import Problem from '../models/Problem.js';
import Match from '../models/Match.js';

const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');

const SAMPLE_PROBLEM = {
  _id: new mongoose.Types.ObjectId(),
  slug: 'integer-root-floor',
  title: 'Integer Root Floor',
  functionName: 'integerRootFloor',
  params: [{ name: 'nodes', type: 'int' }],
  returnType: 'int',
  compareMode: 'exact',
  testCases: [
    { input: { nodes: 4 }, expected: 2, isHidden: false },
    { input: { nodes: 8 }, expected: 2, isHidden: false },
    { input: { nodes: 16 }, expected: 4, isHidden: false },
    { input: { nodes: 0 }, expected: 0, isHidden: true },
    { input: { nodes: 25 }, expected: 5, isHidden: true },
  ],
};

function makeGlStdout(entries) {
  return b64(
    entries.map((entry) => `__GL_CASE__${JSON.stringify(entry)}`).join('\n')
  );
}

test('wrong solution (constant return 2) fails even when Judge0 status is Accepted (id=3)', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM);
  const runner = async ({ stdinPayload }) => {
    const inputs = JSON.parse(stdinPayload);
    const entries = inputs.map((_, index) => ({
      index,
      ok: true,
      output: 2,
      runtimeMs: 3.1,
      stdout: '',
    }));
    return {
      status: { id: 3, description: 'Accepted' },
      stdout: makeGlStdout(entries),
      stderr: null,
      compile_output: null,
    };
  };

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { return 2; };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'wrong_answer');
  assert.equal(result.passed, false);
  assert.equal(result.passedCount, 2);
  assert.equal(result.totalCount, 3);
  assert.equal(result.customCount, 0);
  assert.equal(result.cases[0].status, 'passed');
  assert.equal(result.cases[2].status, 'wrong_answer');
  assert.equal(result.cases[2].userOutput, 2);
  assert.equal(result.cases[2].expected, 4);
});

test('correct solution passes all expected cases', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM);
  const runner = async ({ stdinPayload }) => {
    const inputs = JSON.parse(stdinPayload);
    const entries = inputs.map((inp, index) => ({
      index,
      ok: true,
      output: Math.floor(Math.sqrt(inp.nodes)),
      runtimeMs: 2.0,
      stdout: '',
    }));
    return {
      status: { id: 3, description: 'Accepted' },
      stdout: makeGlStdout(entries),
      stderr: null,
      compile_output: null,
    };
  };

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { return Math.floor(Math.sqrt(nodes)); };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'accepted');
  assert.equal(result.passed, true);
  assert.equal(result.passedCount, 3);
  assert.equal(result.totalCount, 3);
  assert.equal(result.customCount, 0);
  assert.ok(result.cases.every((c) => c.status === 'passed' && c.passed === true));
});

test('runtime error returns runtime_error overall and per failing case', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM);
  const runner = async () => ({
    status: { id: 11, description: 'Runtime Error (NZEC)' },
    stdout: makeGlStdout([
      { index: 0, ok: true, output: 2, runtimeMs: 1.5, stdout: '' },
      { index: 1, ok: false, error: 'ReferenceError: x is not defined', runtimeMs: 1.0, stdout: '' },
    ]),
    stderr: null,
    compile_output: null,
  });

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { return x; };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'runtime_error');
  assert.equal(result.passed, false);
  assert.equal(result.cases[0].status, 'passed');
  assert.equal(result.cases[1].status, 'runtime_error');
  assert.match(result.cases[1].error, /ReferenceError/);
  assert.equal(result.cases[2].status, 'runtime_error');
});

test('compile error returns compile_error across all cases', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM);
  const runner = async () => ({
    status: { id: 6, description: 'Compilation Error' },
    stdout: null,
    stderr: null,
    compile_output: b64('solution.cpp:4: error: expected ; before } token'),
  });

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'class Solution { public: int integerRootFloor(int nodes) { return 0 } };',
    'cpp',
    cases,
    { runner }
  );

  assert.equal(result.status, 'compile_error');
  assert.equal(result.passed, false);
  assert.equal(result.passedCount, 0);
  assert.equal(result.totalCount, 3);
  assert.match(result.compileError, /expected ;/);
  assert.ok(result.cases.every((c) => c.status === 'compile_error' && c.passed === false));
});

test('time limit exceeded returns time_limit overall and per affected case', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM);
  const runner = async () => ({
    status: { id: 5, description: 'Time Limit Exceeded' },
    stdout: '',
    stderr: null,
    compile_output: null,
  });

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { while (true) {} };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'time_limit');
  assert.equal(result.passed, false);
  assert.equal(result.passedCount, 0);
  assert.ok(result.cases.every((c) => c.status === 'time_limit' && c.passed === false));
});

test('custom-only run reports status ran with zero passed/total and no expected field', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM, [{ input: { nodes: 49 } }]);
  const runner = async () => ({
    status: { id: 3, description: 'Accepted' },
    stdout: makeGlStdout([
      { index: 0, ok: true, output: 2, runtimeMs: 2.1, stdout: 'debug line' },
    ]),
    stderr: null,
    compile_output: null,
  });

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { console.log("debug line"); return 2; };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'ran');
  assert.equal(result.passed, false);
  assert.equal(result.passedCount, 0);
  assert.equal(result.totalCount, 0);
  assert.equal(result.customCount, 1);
  assert.equal(result.cases[0].status, 'ran');
  assert.equal(result.cases[0].hasExpected, false);
  assert.equal('expected' in result.cases[0], false);
  assert.equal(result.cases[0].userOutput, 2);
  assert.equal(result.cases[0].stdout, 'debug line');
});

test('mixed visible and custom cases score only visible expected cases and keep custom neutral', async () => {
  const cases = resolveRunCases(SAMPLE_PROBLEM, [
    { input: { nodes: 4 } },
    { input: { nodes: 16 } },
    { input: { nodes: 99 } },
  ]);

  const runner = async () => ({
    status: { id: 3, description: 'Accepted' },
    stdout: makeGlStdout([
      { index: 0, ok: true, output: 2, runtimeMs: 1.1, stdout: '' },
      { index: 1, ok: true, output: 2, runtimeMs: 1.1, stdout: '' },
      { index: 2, ok: true, output: 2, runtimeMs: 1.1, stdout: '' },
    ]),
    stderr: null,
    compile_output: null,
  });

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { return 2; };',
    'javascript',
    cases,
    { runner }
  );

  assert.equal(result.status, 'wrong_answer');
  assert.equal(result.passed, false);
  assert.equal(result.passedCount, 1);
  assert.equal(result.totalCount, 2);
  assert.equal(result.customCount, 1);
  assert.equal(result.cases[0].status, 'passed');
  assert.equal(result.cases[1].status, 'wrong_answer');
  assert.equal(result.cases[1].expected, 4);
  assert.equal(result.cases[2].status, 'ran');
  assert.equal(result.cases[2].hasExpected, false);
  assert.equal('expected' in result.cases[2], false);
});

test('hidden cases omit input, expected, userOutput, and stdout', async () => {
  const allCases = SAMPLE_PROBLEM.testCases.map((tc) => ({
    input: tc.input,
    expected: tc.expected,
    isHidden: Boolean(tc.isHidden),
    hasExpected: true,
  }));

  const runner = async ({ stdinPayload }) => {
    const inputs = JSON.parse(stdinPayload);
    const entries = inputs.map((_, index) => ({
      index,
      ok: true,
      output: 2,
      runtimeMs: 1.0,
      stdout: 'secret log',
    }));
    return {
      status: { id: 3, description: 'Accepted' },
      stdout: makeGlStdout(entries),
      stderr: null,
      compile_output: null,
    };
  };

  const result = await evaluateCases(
    SAMPLE_PROBLEM,
    'var integerRootFloor = function(nodes) { return 2; };',
    'javascript',
    allCases,
    { runner }
  );

  assert.equal(result.status, 'wrong_answer');
  assert.equal(result.passedCount, 2);
  assert.equal(result.totalCount, 5);
  const hiddenCase = result.cases[3];
  assert.equal(hiddenCase.isHidden, true);
  assert.equal(hiddenCase.status, 'wrong_answer');
  assert.equal('input' in hiddenCase, false);
  assert.equal('expected' in hiddenCase, false);
  assert.equal('userOutput' in hiddenCase, false);
  assert.equal('stdout' in hiddenCase, false);
});

test('match:run and practice /run return identical verdicts for the same code and cases', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const matchId = new mongoose.Types.ObjectId();

  const problemQuery = Promise.resolve(SAMPLE_PROBLEM);
  problemQuery.lean = async () => SAMPLE_PROBLEM;
  t.mock.method(Problem, 'findById', () => problemQuery);

  t.mock.method(Match, 'findById', async () => ({
    _id: matchId,
    status: 'active',
    endsAt: new Date(Date.now() + 60_000),
    problems: [SAMPLE_PROBLEM._id],
    players: [
      { user: userId, solvedProblems: [] },
      { user: new mongoose.Types.ObjectId(), solvedProblems: [] },
    ],
  }));

  const runLayer = problemsRouter.stack.find(
    (l) => l.route?.path === '/:id/run' && l.route.methods.post
  );
  assert.ok(runLayer, 'Expected POST /:id/run route on problems router');
  const practiceRunHandler = runLayer.route.stack[runLayer.route.stack.length - 1].handle;

  const scenarios = [
    {
      name: 'stub return 2 with visible + custom cases',
      code: 'var integerRootFloor = function(nodes) { return 2; };',
      customTestCases: [
        { input: { nodes: 4 } },
        { input: { nodes: 8 } },
        { input: { nodes: 16 } },
        { input: { nodes: 99 } },
      ],
      outputsByIndex: [2, 2, 2, 2],
    },
    {
      name: 'custom-only case',
      code: 'var integerRootFloor = function(nodes) { return 2; };',
      customTestCases: [{ input: { nodes: 77 } }],
      outputsByIndex: [2],
    },
    {
      name: 'correct visible cases',
      code: 'var integerRootFloor = function(nodes) { return Math.floor(Math.sqrt(nodes)); };',
      customTestCases: undefined,
      outputsByIndex: [2, 2, 4],
    },
  ];

  for (const scenario of scenarios) {
    const fetchMock = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: { id: 3, description: 'Accepted' },
        stdout: makeGlStdout(
          scenario.outputsByIndex.map((output, index) => ({
            index,
            ok: true,
            output,
            runtimeMs: 4.2,
            stdout: '',
          }))
        ),
        stderr: null,
        compile_output: null,
      }),
    });
    t.mock.method(globalThis, 'fetch', fetchMock);

    // 1) Practice /:id/run
    let practiceStatusCode = 0;
    let practicePayload = null;
    const req = {
      params: { id: String(SAMPLE_PROBLEM._id) },
      body: {
        language: 'javascript',
        code: scenario.code,
        customTestCases: scenario.customTestCases,
      },
      user: { _id: userId },
    };
    const res = {
      status(code) {
        practiceStatusCode = code;
        return this;
      },
      json(body) {
        practicePayload = body;
        return this;
      },
    };
    await practiceRunHandler(req, res);
    assert.equal(practiceStatusCode, 200, `Practice run failed for ${scenario.name}`);

    // 2) Match match:run (use unique userId per scenario to avoid 2s rate-limit in test)
    let matchEvent = null;
    let matchPayload = null;
    const matchUserId = new mongoose.Types.ObjectId();
    t.mock.method(Match, 'findById', async () => ({
      _id: matchId,
      status: 'active',
      endsAt: new Date(Date.now() + 60_000),
      problems: [SAMPLE_PROBLEM._id],
      players: [
        { user: matchUserId, solvedProblems: [] },
        { user: new mongoose.Types.ObjectId(), solvedProblems: [] },
      ],
    }));

    const fakeSocket = {
      user: { _id: matchUserId },
      emit(event, data) {
        matchEvent = event;
        matchPayload = data;
      },
    };

    await handleMatchRun({
      socket: fakeSocket,
      matchId: String(matchId),
      language: 'javascript',
      code: scenario.code,
      customTestCases: scenario.customTestCases,
    });

    assert.equal(matchEvent, 'match:run_result', `Match run failed for ${scenario.name}`);
    assert.equal(matchPayload.status, practicePayload.status);
    assert.equal(matchPayload.passed, practicePayload.passed);
    assert.equal(matchPayload.passedCount, practicePayload.passedCount);
    assert.equal(matchPayload.totalCount, practicePayload.totalCount);
    assert.equal(matchPayload.customCount, practicePayload.customCount);
    assert.deepEqual(matchPayload.cases, practicePayload.cases);
  }
});
