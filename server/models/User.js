import mongoose from 'mongoose';
import {
  boundedBcryptCompare,
  boundedBcryptHash,
  getTargetBcryptCost,
} from '../services/bcryptPool.js';

const preferencesSchema = new mongoose.Schema(
  {
    themeAccent: {
      type: String,
      enum: ['green', 'purple', 'cyan'],
      default: 'green',
    },
    fontSize: {
      type: Number,
      min: 12,
      max: 20,
      default: 14,
    },
    defaultLanguage: {
      type: String,
      enum: ['javascript', 'python', 'cpp', 'java'],
      default: 'javascript',
    },
    soundEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const missionItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    type: { type: String, required: true },
    target: { type: Number, default: 1 },
    progress: { type: Number, default: 0 },
    xpReward: { type: Number, default: 100 },
    claimed: { type: Boolean, default: false },
  },
  { _id: false }
);

const badgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [20, 'Username must be at most 20 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    isBanned: {
      type: Boolean,
      default: false,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    googleId: {
      type: String,
      default: null,
      sparse: true,
      index: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    refreshTokenHash: {
      type: String,
      default: '',
      select: false,
    },
    totpSecret: {
      type: String,
      default: '',
      select: false,
    },
    totpEnabled: {
      type: Boolean,
      default: false,
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    legalAcceptedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    anonymizeAfter: {
      type: Date,
      default: null,
      index: true,
    },
    ratings: {
      blitz: { type: Number, default: 1200 },
      rapid: { type: Number, default: 1200 },
      classic: { type: Number, default: 1200 },
    },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    draws: { type: Number, default: 0 },
    matchesPlayed: { type: Number, default: 0 },
    winStreak: { type: Number, default: 0 },
    avatarId: { type: String, default: 'bronze-01' },
    frameTier: { type: String, default: 'bronze' },
    xp: { type: Number, default: 0 },
    seasonId: { type: String, default: 'S1' },
    seasonBestRating: { type: Number, default: 1200 },
    loginStreak: {
      count: { type: Number, default: 1 },
      lastDate: { type: String, default: '' },
    },
    dailyStreak: {
      current: { type: Number, default: 0 },
      best: { type: Number, default: 0 },
      lastSolvedDateKey: { type: String, default: '' },
      freezes: { type: Number, default: 0 },
      frozenDateKeys: { type: [String], default: [] },
    },
    totalDailySolved: { type: Number, default: 0 },
    notifications: {
      type: [
        new mongoose.Schema(
          {
            id: { type: String, required: true },
            type: { type: String, required: true },
            title: { type: String, required: true },
            message: { type: String, required: true },
            dateKey: { type: String, default: '' },
            read: { type: Boolean, default: false },
            createdAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    classStats: {
      striker: { type: Number, default: 0 },
      scout: { type: Number, default: 0 },
      mastermind: { type: Number, default: 0 },
      tactician: { type: Number, default: 0 },
      defender: { type: Number, default: 0 },
      sniper: { type: Number, default: 0 },
      hacker: { type: Number, default: 0 },
    },
    badges: {
      type: [badgeSchema],
      default: [],
    },
    dailyMissions: {
      date: { type: String, default: '' },
      missions: { type: [missionItemSchema], default: [] },
    },
    missionsClaimedTotal: { type: Number, default: 0 },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.refreshTokenHash;
        delete ret.totpSecret;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ 'ratings.blitz': -1, wins: -1 });
userSchema.index({ 'ratings.rapid': -1, wins: -1 });
userSchema.index({ 'ratings.classic': -1, wins: -1 });
userSchema.index({ 'dailyStreak.current': -1, 'dailyStreak.best': -1 });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await boundedBcryptHash(this.password, getTargetBcryptCost());
});

userSchema.methods.comparePassword = function (candidatePassword) {
  return boundedBcryptCompare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);

export default User;
