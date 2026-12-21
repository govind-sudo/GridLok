import Problem from '../models/Problem.js';
import UserProblemStatus from '../models/UserProblemStatus.js';
import { logger } from './logger.js';

function computeMedian(numbers) {
  if (!numbers || numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return Math.round(sorted[mid]);
}

export function computeNudgedRating({ seedRating, difficulty, solveRate, attempts }) {
  const base = Number(seedRating) || 1200;
  if (attempts < 30) return base;

  const expectedRate = difficulty === 'easy' ? 65 : difficulty === 'medium' ? 48 : 30;
  // Lower solve rate => positive rating nudge; higher solve rate => negative nudge
  const rawDelta = Math.round(((expectedRate - solveRate) / 40) * 300);
  const clampedDelta = Math.max(-300, Math.min(300, rawDelta));
  return Math.max(800, Math.min(2800, base + clampedDelta));
}

export async function recordProblemAttempt({ problemId, passed, solveTimeMs = 0 }) {
  try {
    const problem = await Problem.findById(problemId).select(
      'stats solveRate medianSolveTimeMs rating seedRating difficulty'
    );
    if (!problem) return;

    const attempts = (problem.stats?.attempts || 0) + 1;
    const accepted = (problem.stats?.accepted || 0) + (passed ? 1 : 0);
    const solveTimes = [...(problem.stats?.solveTimesMs || [])];

    if (passed && solveTimeMs > 0) {
      solveTimes.push(Math.round(solveTimeMs));
      if (solveTimes.length > 200) {
        solveTimes.shift();
      }
    }

    const nextSolveRate = Math.round((accepted / attempts) * 1000) / 10;
    problem.stats = {
      attempts,
      accepted,
      solveTimesMs: solveTimes,
    };
    problem.solveRate = nextSolveRate;
    problem.medianSolveTimeMs = computeMedian(solveTimes);

    if (attempts >= 30) {
      const seed = problem.seedRating || problem.rating || 1200;
      problem.rating = computeNudgedRating({
        seedRating: seed,
        difficulty: problem.difficulty,
        solveRate: nextSolveRate,
        attempts,
      });
    }

    await problem.save();
  } catch (err) {
    logger.warn({ err: err.message, problemId }, 'Failed updating problem stats');
  }
}

export async function updateUserProblemStatus({ userId, problemId, passed, runtimeMs = 0 }) {
  if (!userId || !problemId) return;
  try {
    const existing = await UserProblemStatus.findOne({ userId, problemId });
    if (!existing) {
      await UserProblemStatus.create({
        userId,
        problemId,
        status: passed ? 'solved' : 'attempted',
        bestRuntimeMs: passed ? Math.max(1, Math.round(runtimeMs || 0)) : null,
        attempts: 1,
        lastSubmittedAt: new Date(),
      });
      return;
    }

    existing.attempts = (existing.attempts || 0) + 1;
    existing.lastSubmittedAt = new Date();
    if (passed) {
      existing.status = 'solved';
      const rt = Math.max(1, Math.round(runtimeMs || 0));
      existing.bestRuntimeMs =
        existing.bestRuntimeMs === null || existing.bestRuntimeMs === undefined
          ? rt
          : Math.min(existing.bestRuntimeMs, rt);
    }
    await existing.save();
  } catch (err) {
    logger.warn({ err: err.message, userId, problemId }, 'Failed updating user problem status');
  }
}
