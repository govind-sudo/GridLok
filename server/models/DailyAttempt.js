import mongoose from 'mongoose';

const antiCheatEventSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['tab_switch', 'large_paste'],
      required: true,
    },
    timestamp: { type: Date, default: Date.now },
    durationMs: { type: Number, default: 0 },
    length: { type: Number, default: 0 },
  },
  { _id: false }
);

const dailyAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    problem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      required: true,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    solvedAt: {
      type: Date,
      default: null,
    },
    // Ranking time = (solvedAt - startedAt) + wrongSubmissions * 30s
    solveTimeMs: {
      type: Number,
      default: null,
    },
    rawDurationMs: {
      type: Number,
      default: null,
    },
    wrongSubmissions: {
      type: Number,
      default: 0,
    },
    language: {
      type: String,
      enum: ['javascript', 'python', 'cpp', 'java'],
      default: 'javascript',
    },
    status: {
      type: String,
      enum: ['started', 'solved', 'failed'],
      default: 'started',
    },
    codeHash: {
      type: String,
      default: '',
    },
    submittedCode: {
      type: String,
      default: '',
      select: false,
    },
    antiCheatEvents: {
      type: [antiCheatEventSchema],
      default: [],
    },
    reviewStatus: {
      type: String,
      enum: ['none', 'under review', 'cleared', 'voided'],
      default: 'none',
    },
    flagReason: {
      type: String,
      default: '',
    },
    similarityScore: {
      type: Number,
      default: 0,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    excludedFromLeaderboard: {
      type: Boolean,
      default: false,
    },
    rewardGranted: {
      type: Boolean,
      default: false,
    },
    top10BonusGranted: {
      type: Boolean,
      default: false,
    },
    xpAwarded: {
      type: Number,
      default: 0,
    },
    badgesAwarded: {
      type: [String],
      default: [],
    },
    leaderboardPoints: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

dailyAttemptSchema.index({ user: 1, dateKey: 1 }, { unique: true });
dailyAttemptSchema.index({ dateKey: 1, status: 1, solveTimeMs: 1, wrongSubmissions: 1, solvedAt: 1 });
dailyAttemptSchema.index({ dateKey: 1, reviewStatus: 1 });

const DailyAttempt = mongoose.model('DailyAttempt', dailyAttemptSchema);

export default DailyAttempt;
