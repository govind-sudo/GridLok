import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { getISTDateKey } from '../../config/istTime.js';
import DailyAttempt from '../models/DailyAttempt.js';
import DailyChallenge from '../models/DailyChallenge.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import UserProblemStatus from '../models/UserProblemStatus.js';
import { bcryptPool, boundedBcryptCompare } from '../services/bcryptPool.js';
import { connectDB, getMongoOpsMetrics, runWithMongoOpCounter } from '../services/db.js';
import { recordBotSolve } from '../services/bot.js';
import {
  createMatch,
  finishMatch,
  recordAntiCheatEvent,
} from '../services/matchManager.js';
import { initLiveMatchState } from '../services/matchStateStore.js';
import { recordProblemAttempt, updateUserProblemStatus } from '../services/problemStats.js';
import { closeRedis, initRedis } from '../services/redis.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function benchmarkBcryptCosts() {
  const results = [];
  for (const cost of [10, 11, 12]) {
    const t0 = performance.now();
    const salt = await bcrypt.genSalt(cost);
    const hash = await bcrypt.hash('Password123!', salt);
    const hashMs = Math.round((performance.now() - t0) * 100) / 100;

    const singles = [];
    for (let i = 0; i < 5; i += 1) {
      const s = performance.now();
      await bcrypt.compare('Password123!', hash);
      singles.push(performance.now() - s);
    }
    const singleAvgMs = Math.round((singles.reduce((a, b) => a + b, 0) / singles.length) * 100) / 100;

    const burstStart = performance.now();
    await Promise.all(
      Array.from({ length: 20 }, () => boundedBcryptCompare('Password123!', hash))
    );
    const burst20Ms = Math.round((performance.now() - burstStart) * 100) / 100;

    results.push({ cost, singleHashMs: hashMs, singleCompareAvgMs: singleAvgMs, burst20TotalMs: burst20Ms });
  }
  return results;
}

async function main() {
  const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gridlok';
  await connectDB(MONGO_URI);
  await initRedis();

  const suffix = Date.now().toString().slice(-5);
  const cleanup = { userIds: [], matchIds: [], submissionIds: [], dailyKey: null };

  try {
    const bcryptReport = await benchmarkBcryptCosts();

    const [u1, u2] = await User.create([
      {
        username: `wb_a_${suffix}`,
        email: `wb_a_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        legalAcceptedAt: new Date(),
      },
      {
        username: `wb_b_${suffix}`,
        email: `wb_b_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        legalAcceptedAt: new Date(),
      },
    ]);
    cleanup.userIds.push(u1._id, u2._id);

    const problem = await Problem.findOne({ isActive: { $ne: false } }).lean();
    if (!problem) throw new Error('No problem found in DB');

    // 1. Measure Login Mongo Ops (lookup + sync + single save)
    const loginAudit = await runWithMongoOpCounter('login', async () => {
      const user = await User.findOne({ email: u1.email, deletedAt: null }).select('+password +totpSecret');
      await user.comparePassword('Password123!');
      user.failedLoginAttempts = 0;
      user.refreshTokenHash = 'audit-hash';
      await user.save();
    });

    // 2. Measure Practice Submit Mongo Ops
    const practiceAudit = await runWithMongoOpCounter('practice_submit', async () => {
      const sub = await Submission.create({
        userId: u1._id,
        problemId: problem._id,
        language: 'javascript',
        code: 'var solve = () => 1;',
        status: 'accepted',
        passedCount: 5,
        totalCount: 5,
        runtimeMs: 12,
      });
      cleanup.submissionIds.push(sub._id);
      await recordProblemAttempt({ problemId: problem._id, passed: true, solveTimeMs: 12 });
      await updateUserProblemStatus({ userId: u1._id, problemId: problem._id, passed: true, runtimeMs: 12 });
    });

    // 3. Measure Daily Submit Mongo Ops
    const dailyAudit = await runWithMongoOpCounter('daily_submit', async () => {
      const dateKey = getISTDateKey();
      const attempt = await DailyAttempt.create({
        user: u1._id,
        dateKey,
        problem: problem._id,
        startedAt: new Date(Date.now() - 10000),
        status: 'started',
      });
      attempt.status = 'solved';
      attempt.solvedAt = new Date();
      attempt.solveTimeMs = 10000;
      await attempt.save();
      await DailyChallenge.updateOne({ dateKey }, { $inc: { 'stats.solvers': 1 } });
      await DailyAttempt.deleteOne({ _id: attempt._id });
    });

    // 4. Measure Match Lifecycle: Start vs Live Activity vs End
    let createdMatchId;
    const matchStartAudit = await runWithMongoOpCounter('match_start_and_activate', async () => {
      const m = await createMatch({
        timeControl: 'blitz',
        isRated: true,
        playersInfo: [
          { userId: String(u1._id), username: u1.username, isBot: false },
          { userId: String(u2._id), username: u2.username, isBot: false },
        ],
      });
      createdMatchId = m._id;
      cleanup.matchIds.push(m._id);
      await Match.updateOne(
        { _id: m._id },
        { $set: { status: 'active', startedAt: new Date(), endsAt: new Date(Date.now() + 300000) } }
      );
      const activeDoc = await Match.findById(m._id);
      await initLiveMatchState(activeDoc);
    });

    // Live events during match (5 anti-cheat events + bot solve)
    const liveActivityAudit = await runWithMongoOpCounter('live_match_events', async () => {
      for (let i = 0; i < 5; i += 1) {
        await recordAntiCheatEvent({
          matchId: createdMatchId,
          userId: String(u1._id),
          username: u1.username,
          type: i % 2 === 0 ? 'tab_switch' : 'large_paste',
          durationMs: 1200,
          length: 250,
        });
      }
      await recordBotSolve({ matchId: createdMatchId, problem });
    });

    // Match end (single flush)
    const matchEndAudit = await runWithMongoOpCounter('match_end_flush', async () => {
      await finishMatch(createdMatchId, 0, 'all-solved');
    });

    console.log(JSON.stringify({
      bcryptPoolConcurrencyCap: bcryptPool.maxConcurrency,
      bcryptBenchmarks: bcryptReport,
      mongoWriteBudgetAudit: {
        login: loginAudit.mongoOps,
        practiceSubmit: practiceAudit.mongoOps,
        dailySubmit: dailyAudit.mongoOps,
        matchStartAndActivate: matchStartAudit.mongoOps,
        liveMatchActivity5AcEventsPlusSolve: liveActivityAudit.mongoOps,
        matchEndFlush: matchEndAudit.mongoOps,
      },
      opsMonitorSnapshot: getMongoOpsMetrics(),
    }, null, 2));
  } finally {
    if (cleanup.submissionIds.length) {
      await Submission.deleteMany({ _id: { $in: cleanup.submissionIds } }).catch(() => {});
    }
    if (cleanup.matchIds.length) {
      await Match.deleteMany({ _id: { $in: cleanup.matchIds } }).catch(() => {});
    }
    if (cleanup.userIds.length) {
      await UserProblemStatus.deleteMany({ userId: { $in: cleanup.userIds } }).catch(() => {});
      await User.deleteMany({ _id: { $in: cleanup.userIds } }).catch(() => {});
    }
    await closeRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Audit script failed:', err);
  process.exit(1);
});
