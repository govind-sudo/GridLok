import dotenv from 'dotenv';
import mongoose from 'mongoose';
import AuthToken from '../models/AuthToken.js';
import DailyAttempt from '../models/DailyAttempt.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';

dotenv.config();

async function verifyIndexes() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gridlok';
  await mongoose.connect(mongoUri);

  // Ensure indexes are synced
  await Promise.all([
    User.syncIndexes(),
    Problem.syncIndexes(),
    Match.syncIndexes(),
    DailyAttempt.syncIndexes(),
    AuthToken.syncIndexes(),
  ]);

  const authIndexes = await AuthToken.collection.indexes();
  const ttlIndex = authIndexes.find((i) => i.expireAfterSeconds === 0);

  const [lbExplain, probExplain, matchExplain, dailyExplain] = await Promise.all([
    User.find({ isBanned: { $ne: true } })
      .sort({ 'ratings.rapid': -1, wins: -1 })
      .limit(50)
      .explain('executionStats'),
    Problem.find({ isActive: { $ne: false }, difficulty: 'medium' })
      .sort({ rating: 1 })
      .limit(20)
      .explain('executionStats'),
    Match.find({ 'players.user': new mongoose.Types.ObjectId() })
      .sort({ createdAt: -1 })
      .limit(20)
      .explain('executionStats'),
    DailyAttempt.find({ dateKey: '2026-12-21', status: 'solved' })
      .sort({ solveTimeMs: 1, wrongSubmissions: 1, solvedAt: 1 })
      .limit(50)
      .explain('executionStats'),
  ]);

  const findLeafStage = (node) => {
    let cur = node;
    while (cur?.inputStage) {
      cur = cur.inputStage;
    }
    return cur;
  };

  const summarize = (name, exp) => {
    const plan = exp.queryPlanner?.winningPlan;
    const leaf = findLeafStage(plan);
    const stats = exp.executionStats || {};
    return {
      query: name,
      rootStage: plan?.stage || 'UNKNOWN',
      leafStage: leaf?.stage || 'UNKNOWN',
      indexName: leaf?.indexName || 'COLLSCAN',
      nReturned: stats.nReturned ?? 0,
      totalKeysExamined: stats.totalKeysExamined ?? 0,
      totalDocsExamined: stats.totalDocsExamined ?? 0,
      executionTimeMillis: stats.executionTimeMillis ?? 0,
    };
  };

  const results = {
    ttlIndexPresent: Boolean(ttlIndex),
    ttlField: ttlIndex ? Object.keys(ttlIndex.key)[0] : null,
    explains: [
      summarize('Leaderboard (ratings.rapid)', lbExplain),
      summarize('Problem List (difficulty+rating)', probExplain),
      summarize('Match History (players.user+createdAt)', matchExplain),
      summarize('Daily Leaderboard (dateKey+solveTimeMs)', dailyExplain),
    ],
  };

  console.log(JSON.stringify(results, null, 2));
  await mongoose.disconnect();
}

verifyIndexes().catch((err) => {
  console.error('Index verification error:', err);
  process.exit(1);
});
