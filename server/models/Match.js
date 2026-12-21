import mongoose from 'mongoose';

const solvedProblemSchema = new mongoose.Schema(
  {
    problem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      required: true,
    },
    solvedAtMs: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const matchPlayerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isBot: {
      type: Boolean,
      default: false,
    },
    username: {
      type: String,
      required: true,
    },
    avatarId: {
      type: String,
      default: 'bronze-01',
    },
    frameTier: {
      type: String,
      default: 'bronze',
    },
    xp: {
      type: Number,
      default: 0,
    },
    ratingBefore: {
      type: Number,
      default: 1200,
    },
    ratingAfter: {
      type: Number,
      default: 1200,
    },
    score: {
      type: Number,
      default: 0,
    },
    maxDeficit: {
      type: Number,
      default: 0,
    },
    xpEarned: {
      type: Number,
      default: 0,
    },
    newBadges: {
      type: [String],
      default: [],
    },
    solvedProblems: {
      type: [solvedProblemSchema],
      default: [],
    },
    wrongSubmissions: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const antiCheatEventSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    type: { type: String, enum: ['tab_switch', 'large_paste'], required: true },
    timestamp: { type: Date, default: Date.now },
    durationMs: { type: Number, default: 0 },
    length: { type: Number, default: 0 },
  },
  { _id: false }
);

const matchSubmissionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    slot: { type: Number, required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: 'Problem', required: true },
    language: { type: String, required: true },
    code: { type: String, required: true },
    passed: { type: Boolean, required: true },
    solveTimeMs: { type: Number, default: 0 },
    suspicionScore: { type: Number, default: 0 },
    suspicionReasons: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema({
  players: {
    type: [matchPlayerSchema],
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length === 2,
      message: 'A match must have exactly 2 players',
    },
  },
  problems: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      required: true,
    },
  ],
  timeControl: {
    type: String,
    enum: ['blitz', 'rapid', 'classic'],
    required: true,
  },
  isRated: {
    type: Boolean,
    default: true,
  },
  startedAt: {
    type: Date,
    default: null,
  },
  endsAt: {
    type: Date,
    default: null,
  },
  status: {
    type: String,
    enum: ['waiting', 'active', 'finishing', 'finished', 'under review', 'voided'],
    default: 'waiting',
    index: true,
  },
  ratingApplied: {
    type: Boolean,
    default: false,
  },
  winner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  winnerSlot: {
    type: Number,
    default: null,
  },
  firstBloodSlot: {
    type: Number,
    default: null,
  },
  resultReason: {
    type: String,
    enum: ['timeout', 'forfeit', 'all-solved', 'draw', 'voided', 'judge-outage', 'server-restart', null],
    default: null,
  },
  antiCheatEvents: {
    type: [antiCheatEventSchema],
    default: [],
  },
  submissions: {
    type: [matchSubmissionSchema],
    default: [],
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
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

matchSchema.index({ 'players.user': 1, createdAt: -1 });
matchSchema.index({ status: 1, createdAt: -1 });

const Match = mongoose.model('Match', matchSchema);

export default Match;
