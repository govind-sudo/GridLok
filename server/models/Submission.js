import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema({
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
  language: {
    type: String,
    enum: ['javascript', 'python', 'cpp', 'java'],
    required: true,
  },
  code: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: [
      'accepted',
      'wrong_answer',
      'runtime_error',
      'time_limit',
      'compile_error',
      'wrong answer',
      'runtime error',
      'time limit',
      'compile error',
    ],
    required: true,
  },
  passedCount: {
    type: Number,
    required: true,
  },
  totalCount: {
    type: Number,
    required: true,
  },
  runtimeMs: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: { expireAfterSeconds: Number(process.env.SUBMISSION_TTL_SECONDS || 180 * 24 * 60 * 60) },
  },
});

submissionSchema.index({ userId: 1, problemId: 1, createdAt: -1 });

const Submission = mongoose.model('Submission', submissionSchema);

export default Submission;
