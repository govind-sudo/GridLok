import mongoose from 'mongoose';

const challengeSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  opponent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  timeControl: {
    type: String,
    enum: ['blitz', 'rapid', 'classic'],
    default: 'rapid',
  },
  ratedVotes: {
    creator: { type: Boolean, default: false },
    opponent: { type: Boolean, default: false },
  },
  isRated: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ['waiting', 'matched', 'cancelled'],
    default: 'waiting',
  },
  matchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Match',
    default: null,
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 60 * 1000),
    index: { expireAfterSeconds: 0 },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Challenge = mongoose.model('Challenge', challengeSchema);

export default Challenge;
