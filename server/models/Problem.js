import mongoose from 'mongoose';

export const PARAM_TYPES = [
  'int',
  'long',
  'double',
  'string',
  'bool',
  'int[]',
  'string[]',
  'int[][]',
  'char[]',
];

const paramSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: PARAM_TYPES, required: true },
  },
  { _id: false }
);

const exampleSchema = new mongoose.Schema(
  {
    input: { type: String, required: true },
    output: { type: String, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const testCaseSchema = new mongoose.Schema(
  {
    input: { type: mongoose.Schema.Types.Mixed, required: true },
    expected: { type: mongoose.Schema.Types.Mixed, required: true },
    isHidden: { type: Boolean, default: false },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const problemSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      required: true,
    },
    points: {
      type: Number,
      enum: [1, 2, 3],
      required: true,
    },
    class: {
      type: String,
      enum: ['striker', 'scout', 'mastermind', 'tactician', 'defender', 'sniper', 'hacker'],
      default: 'striker',
    },
    rating: {
      type: Number,
      min: 800,
      max: 2800,
      default: 1200,
    },
    seedRating: {
      type: Number,
      min: 800,
      max: 2800,
      default: 1200,
    },
    description: {
      type: String,
      required: true,
    },
    constraints: {
      type: [String],
      default: [],
    },
    examples: {
      type: [exampleSchema],
      default: [],
    },
    topics: {
      type: [String],
      default: [],
    },
    timeControls: {
      type: [String],
      enum: ['blitz', 'rapid', 'classic'],
      default: ['rapid'],
    },
    expectedComplexity: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'disabled'],
      default: 'published',
      index: true,
    },
    inputFormat: {
      type: String,
      default: '',
    },
    outputFormat: {
      type: String,
      default: '',
    },
    functionName: {
      type: String,
      required: true,
      trim: true,
    },
    params: {
      type: [paramSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'Each problem must define at least 1 parameter',
      },
    },
    returnType: {
      type: String,
      enum: PARAM_TYPES,
      required: true,
    },
    compareMode: {
      type: String,
      enum: ['exact', 'unordered'],
      default: 'exact',
    },
    starterCode: {
      javascript: { type: String, required: true },
      python: { type: String, required: true },
      cpp: { type: String, required: true },
      java: { type: String, required: true },
    },
    referenceLanguage: {
      type: String,
      enum: ['python', 'javascript'],
      default: 'python',
    },
    referenceSolution: {
      type: String,
      default: '',
      select: false,
    },
    bruteForceLanguage: {
      type: String,
      enum: ['python', 'javascript'],
      default: 'python',
    },
    bruteForceSolution: {
      type: String,
      default: '',
      select: false,
    },
    selfTestPassedAt: {
      type: Date,
      default: null,
    },
    selfTestSignatureHash: {
      type: String,
      default: '',
    },
    revisions: {
      type: [
        new mongoose.Schema(
          {
            version: { type: Number, required: true },
            snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
            publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            publishedAt: { type: Date, default: Date.now },
            note: { type: String, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    solveRate: {
      type: Number,
      default: 0,
    },
    medianSolveTimeMs: {
      type: Number,
      default: 0,
    },
    stats: {
      attempts: { type: Number, default: 0 },
      accepted: { type: Number, default: 0 },
      solveTimesMs: { type: [Number], default: [] },
    },
    testCases: {
      type: [testCaseSchema],
      validate: {
        validator: function (arr) {
          if (this?.status === 'draft') {
            return Array.isArray(arr) && arr.length >= 1;
          }
          return Array.isArray(arr) && arr.length >= 8;
        },
        message: 'Published problems must have at least 8 test cases (drafts require at least 1)',
      },
    },
  },
  {
    timestamps: true,
  }
);

// Trim redundant standalone rating index (covered by isActive_1_rating_1, difficulty_1_rating_1, class_1_rating_1)
problemSchema.index({ difficulty: 1, rating: 1 });
problemSchema.index({ class: 1, rating: 1 });
problemSchema.index({ topics: 1 });
problemSchema.index({ isActive: 1, rating: 1 });

const Problem = mongoose.model('Problem', problemSchema);

export default Problem;
