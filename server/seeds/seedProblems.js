import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { getClassForTopics } from '../../config/progression.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import Submission from '../models/Submission.js';
import UserProblemStatus from '../models/UserProblemStatus.js';
import { generateAllStarterCodes } from '../services/drivers/index.js';
import { loadProblems } from './problemBank.js';

dotenv.config();

const TOPIC_WEIGHTS = {
  arrays: 0,
  strings: 10,
  'hash-maps': 30,
  'two-pointers': 40,
  'sliding-window': 60,
  math: 40,
  greedy: 70,
  sorting: 50,
  stacks: 70,
  queues: 80,
  'linked-list': 90,
  'binary-search': 95,
  'bit-manipulation': 100,
  heaps: 120,
  recursion: 130,
  trees: 140,
  graphs: 170,
  dp: 200,
};

function computeSeedRating(spec, indexInDifficulty) {
  const cx = String(spec.expectedComplexity || '').toLowerCase();
  let complexityBonus = 0;
  if (cx.includes('2^n') || cx.includes('n!')) complexityBonus = 180;
  else if (cx.includes('n^3')) complexityBonus = 150;
  else if (cx.includes('n^2') || cx.includes('m * n') || cx.includes('n * k')) complexityBonus = 110;
  else if (cx.includes('log')) complexityBonus = 60;

  const topicScore = Math.max(...(spec.topics || []).map((t) => TOPIC_WEIGHTS[t] ?? 40), 0);

  if (spec.difficulty === 'easy') {
    const raw = 800 + Math.round((topicScore * 1.4 + complexityBonus * 0.6 + indexInDifficulty * 5) / 10) * 10;
    return Math.max(800, Math.min(1200, raw));
  }
  if (spec.difficulty === 'medium') {
    const raw = 1300 + Math.round((topicScore * 1.8 + complexityBonus * 0.9 + indexInDifficulty * 6) / 10) * 10;
    return Math.max(1300, Math.min(1900, raw));
  }
  const raw = 2000 + Math.round((topicScore * 2.1 + complexityBonus * 1.5 + indexInDifficulty * 8) / 10) * 10;
  return Math.max(2000, Math.min(2800, raw));
}

async function backfillUserStatuses() {
  const subs = await Submission.find({})
    .select('userId problemId status runtimeMs createdAt')
    .sort({ createdAt: 1 })
    .lean();

  const statusMap = new Map();
  for (const s of subs) {
    const key = `${s.userId}:${s.problemId}`;
    const prev = statusMap.get(key) || {
      userId: s.userId,
      problemId: s.problemId,
      status: 'attempted',
      bestRuntimeMs: null,
      attempts: 0,
      lastSubmittedAt: s.createdAt,
    };
    prev.attempts += 1;
    prev.lastSubmittedAt = s.createdAt;
    if (s.status === 'accepted') {
      prev.status = 'solved';
      const rt = Math.max(1, Math.round(s.runtimeMs || 1));
      prev.bestRuntimeMs = prev.bestRuntimeMs === null ? rt : Math.min(prev.bestRuntimeMs, rt);
    }
    statusMap.set(key, prev);
  }

  const matches = await Match.find({ status: { $in: ['finished', 'active', 'under review'] } })
    .select('players.user players.solvedProblems submissions createdAt')
    .lean();

  for (const m of matches) {
    for (const p of m.players || []) {
      if (!p.user) continue;
      for (const sp of p.solvedProblems || []) {
        const key = `${p.user}:${sp.problem}`;
        const prev = statusMap.get(key) || {
          userId: p.user,
          problemId: sp.problem,
          status: 'solved',
          bestRuntimeMs: null,
          attempts: 1,
          lastSubmittedAt: m.createdAt,
        };
        prev.status = 'solved';
        statusMap.set(key, prev);
      }
    }
  }

  for (const entry of statusMap.values()) {
    await UserProblemStatus.updateOne(
      { userId: entry.userId, problemId: entry.problemId },
      {
        $set: {
          status: entry.status,
          bestRuntimeMs: entry.bestRuntimeMs,
          lastSubmittedAt: entry.lastSubmittedAt,
        },
        $max: { attempts: entry.attempts },
      },
      { upsert: true }
    );
  }
}

async function seed() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not set in environment');
  }

  const problems = await loadProblems();

  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Connected to MongoDB: ${mongoose.connection.host}`);

  const slugs = problems.map((p) => p.slug);
  let upserted = 0;
  let updated = 0;
  const diffCounters = { easy: 0, medium: 0, hard: 0 };

  for (let i = 0; i < problems.length; i += 1) {
    const spec = problems[i];
    const diffIdx = diffCounters[spec.difficulty] || 0;
    diffCounters[spec.difficulty] = diffIdx + 1;

    const number = i + 1;
    const problemClass = getClassForTopics(spec.topics || []).id;
    const seedRating = computeSeedRating(spec, diffIdx);

    const starterCode = generateAllStarterCodes({
      functionName: spec.functionName,
      params: spec.params,
      returnType: spec.returnType,
    });

    const sanitizedCases = spec.testCases.map((tc) => ({
      input: tc.input,
      expected: tc.expected,
      isHidden: Boolean(tc.isHidden),
      explanation: tc.explanation || '',
    }));

    const existing = await Problem.findOne({ slug: spec.slug }).select('stats.attempts').lean();
    const shouldSyncRating = !existing || (existing.stats?.attempts || 0) < 30;

    const setFields = {
      number,
      title: spec.title,
      slug: spec.slug,
      difficulty: spec.difficulty,
      points: spec.points,
      class: problemClass,
      seedRating,
      description: spec.description,
      constraints: spec.constraints,
      examples: spec.examples,
      topics: spec.topics,
      timeControls: spec.timeControls,
      expectedComplexity: spec.expectedComplexity,
      functionName: spec.functionName,
      params: spec.params,
      returnType: spec.returnType,
      compareMode: spec.compareMode || 'exact',
      starterCode,
      referenceSolution: spec.referencePy,
      testCases: sanitizedCases,
    };

    if (shouldSyncRating) {
      setFields.rating = seedRating;
    }

    const res = await Problem.updateOne(
      { slug: spec.slug },
      {
        $set: setFields,
        $setOnInsert: {
          isActive: true,
          solveRate: 0,
          medianSolveTimeMs: 0,
          stats: { attempts: 0, accepted: 0, solveTimesMs: [] },
        },
      },
      { upsert: true }
    );

    if (res.upsertedCount > 0) upserted++;
    else updated++;
  }

  const removed = await Problem.deleteMany({ slug: { $nin: slugs } });
  await Problem.syncIndexes();
  await backfillUserStatuses();

  const counts = problems.reduce((acc, p) => {
    acc[p.difficulty] = (acc[p.difficulty] || 0) + 1;
    return acc;
  }, {});

  console.log(
    `Upserted ${problems.length} problems (inserted: ${upserted}, updated: ${updated}, removed: ${removed.deletedCount}):`,
    counts
  );

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
