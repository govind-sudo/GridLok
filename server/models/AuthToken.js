import mongoose from 'mongoose';

const authTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['verify_email', 'reset_password', 'change_email'],
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    pendingEmail: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// TTL index removes expired verification and password reset tokens automatically
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ user: 1, type: 1 });

const AuthToken = mongoose.model('AuthToken', authTokenSchema);

export default AuthToken;
