import mongoose from 'mongoose';

const userProblemStatusSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  problemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Problem',
    required: true,
    index: true,
  },
  status: {
    type: String,
    enum: ['attempted', 'solved'],
    required: true,
  },
  bestRuntimeMs: {
    type: Number,
    default: null,
  },
  attempts: {
    type: Number,
    default: 1,
  },
  lastSubmittedAt: {
    type: Date,
    default: Date.now,
  },
});

userProblemStatusSchema.index({ userId: 1, problemId: 1 }, { unique: true });

const UserProblemStatus = mongoose.model('UserProblemStatus', userProblemStatusSchema);

export default UserProblemStatus;
