import { getDriver } from './drivers/index.js';
import {
  JudgeBusyError,
  JudgeCircuitOpenError,
  judgeOrchestrator,
} from './judgeQueue.js';
import { logger } from './logger.js';

export const MAX_CODE_BYTES = 64 * 1024;
export { JudgeBusyError, JudgeCircuitOpenError, judgeOrchestrator };

function toBase64(str) {
  return Buffer.from(str ?? '', 'utf8').toString('base64');
}

function fromBase64(str) {
  if (!str) return '';
  return Buffer.from(str, 'base64').toString('utf8');
}

function getJudgeHeaders(apiUrl, apiKey) {
  const headers = { 'Content-Type': 'application/json' };
  const rapidHost = (process.env.JUDGE0_RAPIDAPI_HOST || '').trim();

  if (rapidHost) {
    headers['X-RapidAPI-Host'] = rapidHost;
    if (apiKey) headers['X-RapidAPI-Key'] = apiKey;
    return headers;
  }

  if (!apiKey) return headers;

  if (apiUrl.includes('rapidapi.com')) {
    headers['X-RapidAPI-Key'] = apiKey;
    headers['X-RapidAPI-Host'] = new URL(apiUrl).host;
  } else {
    headers['X-Auth-Token'] = apiKey;
  }
  return headers;
}

function canonicalSortKey(val) {
  if (typeof val === 'number') {
    return `n:${String(val).padStart(20, '0')}`;
  }
  return `j:${JSON.stringify(val)}`;
}

function sortForUnordered(arr) {
  return [...arr].sort((a, b) => {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return canonicalSortKey(a).localeCompare(canonicalSortKey(b));
  });
}

export function deepEqual(actual, expected, returnType, compareMode = 'exact') {
  if (returnType === 'double') {
    if (typeof actual !== 'number' || typeof expected !== 'number') return false;
    return Math.abs(actual - expected) <= 1e-5;
  }

  if (compareMode === 'unordered' && Array.isArray(actual) && Array.isArray(expected)) {
    if (actual.length !== expected.length) return false;
    const sortedA = sortForUnordered(actual);
    const sortedB = sortForUnordered(expected);
    return sortedA.every((item, idx) =>
      deepEqual(item, sortedB[idx], returnType, 'exact')
    );
  }

  if (actual === expected) return true;
  if (actual === null || expected === null) return false;
  if (typeof actual !== typeof expected) return false;

  if (Array.isArray(actual) && Array.isArray(expected)) {
    if (actual.length !== expected.length) return false;
    return actual.every((item, idx) =>
      deepEqual(item, expected[idx], returnType, 'exact')
    );
  }

  if (typeof actual === 'object' && !Array.isArray(actual) && !Array.isArray(expected)) {
    const keysA = Object.keys(actual);
    const keysB = Object.keys(expected);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (k) =>
        Object.prototype.hasOwnProperty.call(expected, k) &&
        deepEqual(actual[k], expected[k], returnType, 'exact')
    );
  }

  return false;
}

function parseCaseLines(stdout) {
  const map = new Map();
  if (!stdout) return map;

  for (const line of stdout.split(/\r?\n/)) {
    if (!line.startsWith('__GL_CASE__')) continue;
    try {
      const parsed = JSON.parse(line.slice('__GL_CASE__'.length));
      if (typeof parsed.index === 'number') {
        map.set(parsed.index, parsed);
      }
    } catch {
      // Ignore malformed partial line
    }
  }
  return map;
}

function getJudgeSandboxLimits() {
  return {
    cpu_time_limit: Number(process.env.JUDGE0_CPU_TIME_LIMIT || 5),
    wall_time_limit: Number(process.env.JUDGE0_WALL_TIME_LIMIT || 10),
    memory_limit: Number(process.env.JUDGE0_MEMORY_LIMIT || 262144),
    stack_limit: Number(process.env.JUDGE0_STACK_LIMIT || 65536),
    max_file_size: Number(process.env.JUDGE0_MAX_FILE_SIZE || 4096),
    max_processes_and_or_threads: Number(process.env.JUDGE0_MAX_PROCESSES || 60),
    enable_network: false,
  };
}

export async function checkJudgeHealth() {
  const apiUrl = (process.env.JUDGE0_API_URL || 'https://ce.judge0.com').replace(/\/+$/, '');
  const apiKey = process.env.JUDGE0_API_KEY || '';
  try {
    const res = await fetch(`${apiUrl}/about`, {
      method: 'GET',
      headers: getJudgeHeaders(apiUrl, apiKey),
      signal: AbortSignal.timeout(3000),
    });
    return {
      ok: res.ok,
      status: res.status,
      circuitOpen: judgeOrchestrator.isCircuitOpen(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err.message,
      circuitOpen: judgeOrchestrator.isCircuitOpen(),
    };
  }
}

export async function submitToJudgeWithRetry({ apiUrl, apiKey, languageId, sourceCode, stdinPayload }) {
  const maxAttempts = 3;
  const timeoutMs = Number(process.env.JUDGE0_HTTP_TIMEOUT_MS || 25000);
  const limits = getJudgeSandboxLimits();

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(`${apiUrl}/submissions?base64_encoded=true&wait=true`, {
        method: 'POST',
        headers: getJudgeHeaders(apiUrl, apiKey),
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          language_id: languageId,
          source_code: toBase64(sourceCode),
          stdin: toBase64(stdinPayload),
          ...limits,
        }),
      });
    } catch (networkErr) {
      logger.warn({ err: networkErr.message, attempt }, 'Judge0 network error, retrying');
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      throw networkErr;
    }

    if (response.status === 429 || response.status >= 500) {
      logger.warn({ status: response.status, attempt }, 'Judge0 infrastructure error, retrying');
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      const err = new JudgeBusyError('judge busy, retrying — please submit again shortly');
      throw err;
    }

    if (!response.ok) {
      const errText = await response.text();
      const err = new Error(`Judge0 request failed (${response.status}): ${errText}`);
      if (response.status >= 400 && response.status < 500) {
        err.isUserError = true;
      }
      throw err;
    }

    return response.json();
  }
}

judgeOrchestrator.setExecutor(submitToJudgeWithRetry);

/**
 * Resolve run cases strictly from visible DB cases + optional custom inputs.
 * Hidden test cases are never run, matched, or exposed in Run mode.
 */
export function resolveRunCases(problem, customTestCases) {
  const visibleDbCases = (problem?.testCases || []).filter((tc) => !tc.isHidden);

  if (!Array.isArray(customTestCases) || customTestCases.length === 0) {
    return visibleDbCases.map((tc) => ({
      input: tc.input,
      expected: tc.expected,
      isHidden: false,
      hasExpected: true,
    }));
  }

  return customTestCases.slice(0, 10).map((tc) => {
    const input = tc?.input || {};
    const matchingVisible = visibleDbCases.find((ptc) =>
      deepEqual(ptc.input, input, 'exact')
    );

    if (matchingVisible) {
      return {
        input,
        expected: matchingVisible.expected,
        isHidden: false,
        hasExpected: true,
      };
    }

    return {
      input,
      expected: undefined,
      isHidden: false,
      hasExpected: false,
    };
  });
}

/**
 * Single shared evaluator used across Practice Run/Submit, Match Run/Submit,
 * Friend Challenges, and Admin Self-Test.
 * Pass/fail is determined strictly by deep JSON comparison against expected output,
 * never by Judge0's execution status ("Accepted" only means the program exited 0).
 */
export async function evaluateCases(
  problem,
  code,
  language,
  cases,
  { runner, userId = null, source = 'practice' } = {}
) {
  if (typeof code !== 'string' || !code.trim()) {
    const err = new Error('Source code cannot be empty');
    err.isUserError = true;
    throw err;
  }
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
    const err = new Error('Code exceeds maximum allowed size of 64KB');
    err.isUserError = true;
    throw err;
  }
  if (!Array.isArray(cases) || cases.length === 0) {
    const err = new Error('No test cases to evaluate');
    err.isUserError = true;
    throw err;
  }

  const driver = getDriver(language);
  const sourceCode = driver.buildHarness({
    userCode: code,
    functionName: problem.functionName,
    params: problem.params,
    returnType: problem.returnType,
  });

  const stdinPayload = JSON.stringify(cases.map((tc) => tc.input));
  const apiUrl = (process.env.JUDGE0_API_URL || 'https://ce.judge0.com').replace(/\/+$/, '');
  const apiKey = process.env.JUDGE0_API_KEY || '';

  const invokeRunner =
    runner ||
    ((payload) =>
      judgeOrchestrator.enqueue({
        userId,
        source,
        payload,
        taskFn: () => submitToJudgeWithRetry(payload),
      }));

  const data = await invokeRunner({
    apiUrl,
    apiKey,
    languageId: driver.languageId,
    sourceCode,
    stdinPayload,
  });

  const statusId = data.status?.id;
  const stdout = fromBase64(data.stdout);
  const stderr = fromBase64(data.stderr);
  const compileOutput = fromBase64(data.compile_output);
  const message = data.message || '';

  const parsedMap = parseCaseLines(stdout);
  const rawStderr = (stderr || compileOutput || message || '').trim();
  const isSyntaxCompileErr =
    statusId === 6 ||
    (parsedMap.size === 0 &&
      (language === 'javascript' || language === 'python') &&
      /\b(SyntaxError|IndentationError|TabError)\b/.test(rawStderr));

  const expectedTotal = cases.filter(
    (tc) => tc.hasExpected !== false && tc.expected !== undefined
  ).length;
  const customTotal = cases.length - expectedTotal;

  if (isSyntaxCompileErr) {
    const compileMsg = (compileOutput || stderr || message || 'Compilation failed').trim();
    const outCases = cases.map((tc, index) => {
      const isHidden = Boolean(tc.isHidden);
      const hasExpected = tc.hasExpected !== false && tc.expected !== undefined;
      return {
        index,
        isHidden,
        hasExpected,
        passed: false,
        status: 'compile_error',
        runtimeMs: 0,
        error: compileMsg,
        ...(isHidden
          ? {}
          : {
              input: tc.input,
              userOutput: null,
              ...(hasExpected ? { expected: tc.expected } : {}),
              stdout: '',
            }),
      };
    });

    return {
      status: 'compile_error',
      passed: false,
      passedCount: 0,
      totalCount: expectedTotal,
      customCount: customTotal,
      runtimeMs: 0,
      compileError: compileMsg,
      cases: outCases,
    };
  }

  const outCases = cases.map((tc, index) => {
    const entry = parsedMap.get(index);
    const isHidden = Boolean(tc.isHidden);
    const hasExpected = tc.hasExpected !== false && tc.expected !== undefined;

    if (!entry) {
      const isTle = statusId === 5;
      const errStatus = isTle ? 'time_limit' : 'runtime_error';
      const errMsg = isTle
        ? 'Time Limit Exceeded'
        : rawStderr || data.status?.description || 'Execution stopped unexpectedly';

      return {
        index,
        isHidden,
        hasExpected,
        passed: false,
        status: errStatus,
        runtimeMs: isTle ? 5000 : 0,
        error: errMsg,
        ...(isHidden
          ? {}
          : {
              input: tc.input,
              userOutput: null,
              ...(hasExpected ? { expected: tc.expected } : {}),
              stdout: '',
            }),
      };
    }

    if (!entry.ok) {
      return {
        index,
        isHidden,
        hasExpected,
        passed: false,
        status: 'runtime_error',
        runtimeMs: entry.runtimeMs ?? 0,
        error: entry.error || 'Runtime error',
        ...(isHidden
          ? {}
          : {
              input: tc.input,
              userOutput: null,
              ...(hasExpected ? { expected: tc.expected } : {}),
              stdout: entry.stdout || '',
            }),
      };
    }

    if (!hasExpected) {
      return {
        index,
        isHidden: false,
        hasExpected: false,
        passed: false,
        status: 'ran',
        runtimeMs: entry.runtimeMs ?? 0,
        error: '',
        input: tc.input,
        userOutput: entry.output,
        stdout: entry.stdout || '',
      };
    }

    const isMatch = deepEqual(
      entry.output,
      tc.expected,
      problem.returnType,
      problem.compareMode
    );

    return {
      index,
      isHidden,
      hasExpected: true,
      passed: isMatch,
      status: isMatch ? 'passed' : 'wrong_answer',
      runtimeMs: entry.runtimeMs ?? 0,
      error: '',
      ...(isHidden
        ? {}
        : {
            input: tc.input,
            userOutput: entry.output,
            expected: tc.expected,
            stdout: entry.stdout || '',
          }),
    };
  });

  const expectedCases = outCases.filter((c) => c.hasExpected);
  const customCases = outCases.filter((c) => !c.hasExpected);
  const passedCount = expectedCases.filter((c) => c.status === 'passed').length;
  const totalCount = expectedCases.length;
  const customCount = customCases.length;

  const tleCase = outCases.find((c) => c.status === 'time_limit');
  const rteCase = outCases.find((c) => c.status === 'runtime_error');

  let overallStatus;
  let overallPassed = false;

  if (tleCase) {
    overallStatus = 'time_limit';
  } else if (rteCase) {
    overallStatus = 'runtime_error';
  } else if (totalCount === 0) {
    overallStatus = 'ran';
    overallPassed = false;
  } else if (passedCount === totalCount) {
    overallStatus = 'accepted';
    overallPassed = true;
  } else {
    overallStatus = 'wrong_answer';
  }

  const totalRuntime =
    Math.round(outCases.reduce((acc, c) => acc + (c.runtimeMs || 0), 0) * 100) / 100;

  return {
    status: overallStatus,
    passed: overallPassed,
    passedCount,
    totalCount,
    customCount,
    runtimeMs: totalRuntime,
    compileError: '',
    cases: outCases,
  };
}

export function executeBatch({ language, code, problem, testCases }) {
  return evaluateCases(problem, code, language, testCases);
}
