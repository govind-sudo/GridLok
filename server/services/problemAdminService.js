import crypto from 'crypto';
import { getISTDateKey } from '../../config/istTime.js';
import { getClassForTopics, PROBLEM_CLASSES } from '../../config/progression.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Match from '../models/Match.js';
import Problem, { PARAM_TYPES } from '../models/Problem.js';
import Submission from '../models/Submission.js';
import { generateAllStarterCodes } from './drivers/index.js';
import { deepEqual, evaluateCases } from './judge.js';

export const POINTS_BY_DIFFICULTY = {
  easy: 1,
  medium: 2,
  hard: 3,
};

const VALID_CLASS_IDS = new Set(PROBLEM_CLASSES.map((c) => c.id));
const VALID_TIME_CONTROLS = new Set(['blitz', 'rapid', 'classic']);

export function slugifyTitle(title = '') {
  return String(title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function validateTypedValue(value, type) {
  switch (type) {
    case 'int':
      return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
    case 'long':
      return Number.isInteger(value);
    case 'double':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'bool':
      return typeof value === 'boolean';
    case 'int[]':
      return Array.isArray(value) && value.every((x) => Number.isInteger(x));
    case 'string[]':
      return Array.isArray(value) && value.every((x) => typeof x === 'string');
    case 'int[][]':
      return (
        Array.isArray(value) &&
        value.every((row) => Array.isArray(row) && row.every((x) => Number.isInteger(x)))
      );
    case 'char[]':
      return Array.isArray(value) && value.every((x) => typeof x === 'string' && x.length === 1);
    default:
      return false;
  }
}

export function normalizeAndValidateProblemPayload(raw = {}, { requirePublishReady = false } = {}) {
  const errors = [];
  const title = String(raw.title || '').trim();
  const slug = slugifyTitle(raw.slug || title);
  const difficulty = String(raw.difficulty || '').toLowerCase().trim();
  const points = POINTS_BY_DIFFICULTY[difficulty] || 1;
  const ratingRaw = Number(raw.rating);
  const rating = Number.isFinite(ratingRaw) ? Math.round(ratingRaw) : 1200;
  const topics = Array.isArray(raw.topics)
    ? [...new Set(raw.topics.map((t) => String(t).trim().toLowerCase()).filter(Boolean))]
    : [];
  const cls =
    raw.class && VALID_CLASS_IDS.has(raw.class)
      ? raw.class
      : getClassForTopics(topics).id;
  const description = String(raw.description || '').trim();
  const inputFormat = String(raw.inputFormat || '').trim();
  const outputFormat = String(raw.outputFormat || '').trim();
  const constraints = Array.isArray(raw.constraints)
    ? raw.constraints.map((c) => String(c).trim()).filter(Boolean)
    : [];
  const examples = Array.isArray(raw.examples)
    ? raw.examples.map((ex) => ({
        input: String(ex?.input || '').trim(),
        output: String(ex?.output || '').trim(),
        explanation: String(ex?.explanation || '').trim(),
      }))
    : [];

  const functionName = String(raw.functionName || '').trim();
  const params = Array.isArray(raw.params)
    ? raw.params.map((p) => ({
        name: String(p?.name || '').trim(),
        type: String(p?.type || '').trim(),
      }))
    : [];
  const returnType = String(raw.returnType || '').trim();
  const compareMode = raw.compareMode === 'unordered' ? 'unordered' : 'exact';
  const timeControls = Array.isArray(raw.timeControls)
    ? [...new Set(raw.timeControls.filter((tc) => VALID_TIME_CONTROLS.has(tc)))]
    : ['rapid'];

  const referenceLanguage = raw.referenceLanguage === 'javascript' ? 'javascript' : 'python';
  const referenceSolution = String(raw.referenceSolution || raw.referencePy || '');
  const bruteForceLanguage = raw.bruteForceLanguage === 'javascript' ? 'javascript' : 'python';
  const bruteForceSolution = String(raw.bruteForceSolution || raw.bruteForcePy || '');

  const testCases = Array.isArray(raw.testCases)
    ? raw.testCases.map((tc) => ({
        input: tc?.input && typeof tc.input === 'object' ? tc.input : {},
        expected: tc?.expected,
        isHidden: Boolean(tc?.isHidden),
        explanation: String(tc?.explanation || '').trim(),
      }))
    : [];

  if (!title || title.length < 3) errors.push('Title must be at least 3 characters');
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) errors.push('Slug must contain only lowercase letters, numbers, and hyphens');
  if (!['easy', 'medium', 'hard'].includes(difficulty)) errors.push('Difficulty must be easy, medium, or hard');
  if (!Number.isFinite(ratingRaw) || rating < 800 || rating > 2800) {
    errors.push('Rating must be between 800 and 2800');
  }
  if (!description) errors.push('Problem statement is required');
  if (!functionName || !/^[A-Za-z_]\w*$/.test(functionName)) {
    errors.push('Function name must be a valid identifier');
  }
  if (params.length < 1) {
    errors.push('At least 1 parameter is required');
  } else {
    const seenParams = new Set();
    params.forEach((p, idx) => {
      if (!p.name || !/^[A-Za-z_]\w*$/.test(p.name)) {
        errors.push(`Parameter #${idx + 1} has an invalid name`);
      } else if (seenParams.has(p.name)) {
        errors.push(`Duplicate parameter name "${p.name}"`);
      }
      seenParams.add(p.name);
      if (!PARAM_TYPES.includes(p.type)) {
        errors.push(`Parameter "${p.name || idx + 1}" has unsupported type "${p.type}"`);
      }
    });
  }
  if (!PARAM_TYPES.includes(returnType)) {
    errors.push(`Unsupported returnType "${returnType}"`);
  }
  if (timeControls.length === 0) {
    errors.push('Select at least one time control (blitz, rapid, classic)');
  }

  if (requirePublishReady) {
    if (topics.length === 0) errors.push('Select at least one topic to publish');
    if (examples.length < 2) errors.push('At least 2 examples are required to publish');
    if (examples.some((ex) => !ex.input || !ex.output || !ex.explanation)) {
      errors.push('Every example must include input, output, and explanation');
    }
    if (testCases.length < 8) {
      errors.push(`Published problems require at least 8 test cases (got ${testCases.length})`);
    }
    if (!referenceSolution.trim()) {
      errors.push('Reference solution is required to publish');
    }
  } else if (testCases.length < 1) {
    errors.push('At least 1 test case is required even for drafts');
  }

  if (errors.length === 0 || (params.length > 0 && PARAM_TYPES.includes(returnType))) {
    testCases.forEach((tc, idx) => {
      for (const p of params) {
        if (!Object.prototype.hasOwnProperty.call(tc.input, p.name)) {
          errors.push(`Case #${idx + 1}: missing input for "${p.name}"`);
        } else if (PARAM_TYPES.includes(p.type) && !validateTypedValue(tc.input[p.name], p.type)) {
          errors.push(`Case #${idx + 1}: "${p.name}" is not a valid ${p.type}`);
        }
      }
      if (tc.expected === undefined || tc.expected === null || !validateTypedValue(tc.expected, returnType)) {
        errors.push(`Case #${idx + 1}: expected output is not a valid ${returnType}`);
      }
    });
  }

  const starterCode =
    functionName && params.length > 0 && params.every((p) => PARAM_TYPES.includes(p.type)) && PARAM_TYPES.includes(returnType)
      ? generateAllStarterCodes({ functionName, params, returnType })
      : { javascript: '', python: '', cpp: '', java: '' };

  return {
    errors,
    normalized: {
      title,
      slug,
      difficulty,
      points,
      class: cls,
      rating: Math.max(800, Math.min(2800, rating)),
      seedRating: Math.max(800, Math.min(2800, rating)),
      topics,
      description,
      inputFormat,
      outputFormat,
      constraints,
      examples,
      functionName,
      params,
      returnType,
      compareMode,
      timeControls: timeControls.length > 0 ? timeControls : ['rapid'],
      starterCode,
      referenceLanguage,
      referenceSolution,
      bruteForceLanguage,
      bruteForceSolution,
      expectedComplexity: String(raw.expectedComplexity || '').trim(),
      testCases,
    },
  };
}

function wordSet(text = '') {
  return new Set(
    String(text)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function hasEdgeCase(testCases = [], params = []) {
  return testCases.some((tc) =>
    params.some((p) => {
      const v = tc.input?.[p.name];
      if (v === undefined || v === null) return false;
      if (p.type === 'int' || p.type === 'long') return v <= 1;
      if (p.type === 'double') return Math.abs(v) <= 1;
      if (p.type === 'string') return v.length <= 1;
      if (Array.isArray(v)) return v.length <= 1;
      return false;
    })
  );
}

function hasLargeCase(testCases = [], params = []) {
  return testCases.some((tc) =>
    params.some((p) => {
      const v = tc.input?.[p.name];
      if (v === undefined || v === null) return false;
      if (p.type === 'int' || p.type === 'long') return Math.abs(v) >= 1000;
      if (p.type === 'string') return v.length >= 50;
      if (p.type === 'int[][]') {
        return Array.isArray(v) && (v.length >= 25 || v.some((r) => Array.isArray(r) && r.length >= 25));
      }
      if (Array.isArray(v)) return v.length >= 100;
      return false;
    })
  );
}

export function computeQualityWarnings(candidate, existingProblems = [], currentId = null) {
  const warnings = [];
  const tcs = candidate?.testCases || [];
  const params = candidate?.params || [];
  const hiddenCount = tcs.filter((tc) => tc.isHidden).length;

  if (tcs.length < 8) {
    warnings.push({ code: 'few_cases', message: `Only ${tcs.length} test cases (recommended 8+)` });
  }
  if (tcs.length > 0 && hiddenCount / tcs.length < 0.4) {
    warnings.push({
      code: 'low_hidden',
      message: `Hidden test ratio is ${Math.round((hiddenCount / tcs.length) * 100)}% (recommended >= 40%)`,
    });
  }
  if (!hasEdgeCase(tcs, params)) {
    warnings.push({
      code: 'no_edge_case',
      message: 'No minimum/empty edge case detected (e.g. 0, empty string, or <=1 element array)',
    });
  }
  if (!hasLargeCase(tcs, params)) {
    warnings.push({
      code: 'no_large_case',
      message: 'No large-input stress test detected (array >= 100 or n >= 1000)',
    });
  }
  if (!candidate?.description || candidate.description.trim().length < 80) {
    warnings.push({
      code: 'short_statement',
      message: 'Problem statement is under 80 characters',
    });
  }
  if (!candidate?.rating || candidate.rating < 800 || candidate.rating > 2800) {
    warnings.push({
      code: 'missing_rating',
      message: 'Valid calibrated rating (800-2800) is missing',
    });
  }

  const titleWords = wordSet(candidate?.title || '');
  const descWords = wordSet(candidate?.description || '');
  for (const other of existingProblems) {
    if (currentId && String(other._id) === String(currentId)) continue;
    const titleSim = jaccardSimilarity(titleWords, wordSet(other.title || ''));
    const descSim = jaccardSimilarity(descWords, wordSet(other.description || ''));
    if (titleSim >= 0.65 || descSim >= 0.55) {
      warnings.push({
        code: 'similar_problem',
        message: `Similar content detected with existing problem "${other.title}"`,
      });
      break;
    }
  }

  return warnings;
}

export function computeSelfTestSignatureHash(problemData) {
  const payload = {
    functionName: problemData.functionName,
    params: problemData.params,
    returnType: problemData.returnType,
    compareMode: problemData.compareMode || 'exact',
    referenceLanguage: problemData.referenceLanguage || 'python',
    referenceSolution: problemData.referenceSolution || '',
    bruteForceLanguage: problemData.bruteForceLanguage || 'python',
    bruteForceSolution: problemData.bruteForceSolution || '',
    testCases: (problemData.testCases || []).map((tc) => ({
      input: tc.input,
      expected: tc.expected,
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function randomValueForType(type) {
  switch (type) {
    case 'int':
      return randomInt(0, 50);
    case 'long':
      return randomInt(0, 5000);
    case 'double':
      return Math.round((Math.random() * 100 - 20) * 100) / 100;
    case 'bool':
      return Math.random() >= 0.5;
    case 'string': {
      const len = randomInt(1, 10);
      let s = '';
      for (let i = 0; i < len; i += 1) s += String.fromCharCode(97 + randomInt(0, 5));
      return s;
    }
    case 'int[]': {
      const len = randomInt(1, 10);
      return Array.from({ length: len }, () => randomInt(-15, 25));
    }
    case 'string[]': {
      const len = randomInt(1, 6);
      return Array.from({ length: len }, () => randomValueForType('string'));
    }
    case 'int[][]': {
      const rows = randomInt(1, 4);
      const cols = randomInt(1, 4);
      return Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => randomInt(0, 15))
      );
    }
    case 'char[]': {
      const len = randomInt(1, 8);
      return Array.from({ length: len }, () => String.fromCharCode(97 + randomInt(0, 5)));
    }
    default:
      return 0;
  }
}

export function generateFuzzInputs(params = [], count = 100) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const inp = {};
    for (const p of params) {
      inp[p.name] = randomValueForType(p.type);
    }
    list.push({ input: inp, expected: undefined, isHidden: false, hasExpected: false });
  }
  return list;
}

export async function runProblemSelfTest(problemData, { judgeEvaluator = evaluateCases } = {}) {
  const refLang = problemData.referenceLanguage === 'javascript' ? 'javascript' : 'python';
  const refCode = String(problemData.referenceSolution || '').trim();
  if (!refCode) {
    return {
      passed: false,
      status: 'error',
      error: 'Reference solution is empty',
      passedCount: 0,
      totalCount: problemData.testCases?.length || 0,
      cases: [],
      fuzz: null,
    };
  }

  const expectedCases = (problemData.testCases || []).map((tc) => ({
    input: tc.input,
    expected: tc.expected,
    isHidden: false,
    hasExpected: true,
  }));

  const refExec = await judgeEvaluator(problemData, refCode, refLang, expectedCases);

  let fuzzSummary = null;
  const bruteCode = String(problemData.bruteForceSolution || '').trim();
  if (refExec.passed && bruteCode) {
    const bruteLang = problemData.bruteForceLanguage === 'javascript' ? 'javascript' : 'python';
    const fuzzCases = generateFuzzInputs(problemData.params || [], 100);
    const [refFuzz, bruteFuzz] = await Promise.all([
      judgeEvaluator(problemData, refCode, refLang, fuzzCases),
      judgeEvaluator(problemData, bruteCode, bruteLang, fuzzCases),
    ]);

    let mismatch = null;
    for (let i = 0; i < fuzzCases.length; i += 1) {
      const rCase = refFuzz.cases?.[i];
      const bCase = bruteFuzz.cases?.[i];
      if (!rCase || !bCase || rCase.status !== 'ran' || bCase.status !== 'ran') {
        mismatch = {
          index: i,
          input: fuzzCases[i].input,
          refStatus: rCase?.status || 'error',
          bruteStatus: bCase?.status || 'error',
          error: rCase?.error || bCase?.error || 'Brute-force or reference execution error on fuzz input',
        };
        break;
      }
      const same = deepEqual(
        rCase.userOutput,
        bCase.userOutput,
        problemData.returnType,
        problemData.compareMode
      );
      if (!same) {
        mismatch = {
          index: i,
          input: fuzzCases[i].input,
          refOutput: rCase.userOutput,
          bruteOutput: bCase.userOutput,
        };
        break;
      }
    }

    fuzzSummary = {
      testedCount: fuzzCases.length,
      passed: !mismatch,
      mismatch,
    };
  }

  const allPassed = Boolean(refExec.passed && (!fuzzSummary || fuzzSummary.passed));
  return {
    passed: allPassed,
    status: !refExec.passed ? refExec.status : fuzzSummary && !fuzzSummary.passed ? 'fuzz_mismatch' : 'accepted',
    passedCount: refExec.passedCount,
    totalCount: refExec.totalCount,
    runtimeMs: refExec.runtimeMs,
    compileError: refExec.compileError,
    cases: refExec.cases,
    fuzz: fuzzSummary,
  };
}

export async function isProblemEditLockedByDaily(problemId) {
  const todayKey = getISTDateKey();
  const lockedChallenge = await DailyChallenge.findOne({
    problem: problemId,
    $or: [{ status: { $in: ['live', 'ended'] } }, { dateKey: { $lte: todayKey } }],
  })
    .select('dateKey status')
    .lean();

  if (!lockedChallenge) return { locked: false };
  return {
    locked: true,
    dateKey: lockedChallenge.dateKey,
    status: lockedChallenge.status,
    message: `Test cases and signature are locked because this problem is used by ${lockedChallenge.status} daily challenge (${lockedChallenge.dateKey}). Use Emergency Replace on /admin > Daily for live today changes.`,
  };
}

export async function checkProblemUsage(problemId) {
  const [matchCount, dailyCount, submissionCount, dailyAttemptCount] = await Promise.all([
    Match.countDocuments({ problems: problemId }),
    DailyChallenge.countDocuments({ problem: problemId }),
    Submission.countDocuments({ problem: problemId }),
    DailyAttempt.countDocuments({ problem: problemId }),
  ]);

  const futureScheduledDaily = await DailyChallenge.find({
    problem: problemId,
    status: 'scheduled',
    dateKey: { $gt: getISTDateKey() },
  })
    .select('dateKey')
    .lean();

  return {
    matchCount,
    dailyCount,
    submissionCount,
    dailyAttemptCount,
    totalUsage: matchCount + dailyCount + submissionCount + dailyAttemptCount,
    futureScheduledDates: futureScheduledDaily.map((d) => d.dateKey),
  };
}

export async function getNextFreeDailyDateKey(startOffsetDays = 1) {
  const todayKey = getISTDateKey();
  const existing = await DailyChallenge.find({ dateKey: { $gt: todayKey } })
    .select('dateKey')
    .lean();
  const taken = new Set(existing.map((d) => d.dateKey));
  const [y, m, d] = todayKey.split('-').map(Number);
  for (let i = startOffsetDays; i <= 365; i += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const dk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
      dt.getUTCDate()
    ).padStart(2, '0')}`;
    if (!taken.has(dk)) return dk;
  }
  return null;
}

export async function buildProblemDiff(existingDoc, nextNormalized) {
  const fieldsToCompare = [
    'title',
    'difficulty',
    'rating',
    'class',
    'topics',
    'description',
    'inputFormat',
    'outputFormat',
    'constraints',
    'examples',
    'functionName',
    'params',
    'returnType',
    'compareMode',
    'timeControls',
    'testCases',
    'referenceSolution',
  ];
  const changes = [];
  for (const field of fieldsToCompare) {
    const prevVal = existingDoc[field];
    const nextVal = nextNormalized[field];
    if (JSON.stringify(prevVal ?? '') !== JSON.stringify(nextVal ?? '')) {
      changes.push({
        field,
        before:
          field === 'testCases'
            ? `${(prevVal || []).length} cases`
            : field === 'referenceSolution'
              ? `${String(prevVal || '').length} chars`
              : prevVal,
        after:
          field === 'testCases'
            ? `${(nextVal || []).length} cases`
            : field === 'referenceSolution'
              ? `${String(nextVal || '').length} chars`
              : nextVal,
      });
    }
  }
  return changes;
}
