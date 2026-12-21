import mongoose from 'mongoose';

const replaceHistorySchema = new mongoose.Schema(
  {
    oldProblem: { type: mongoose.Schema.Types.ObjectId, ref: 'Problem' },
    newProblem: { type: mongoose.Schema.Types.ObjectId, ref: 'Problem' },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, required: true, trim: true },
    replacedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const dailyChallengeSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    problem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    source: {
      type: String,
      enum: ['admin', 'auto'],
      default: 'admin',
    },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'ended'],
      default: 'scheduled',
      index: true,
    },
    stats: {
      participants: { type: Number, default: 0 },
      solvers: { type: Number, default: 0 },
    },
    replaceHistory: {
      type: [replaceHistorySchema],
      default: [],
    },
    finalizedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

dailyChallengeSchema.index({ status: 1, dateKey: 1 });

const DailyChallenge = mongoose.model('DailyChallenge', dailyChallengeSchema);

export default DailyChallenge;
