import mongoose from 'mongoose';

const dailyLockSchema = new mongoose.Schema({
  jobKey: {
    type: String,
    required: true,
    unique: true,
  },
  lockedAt: {
    type: Date,
    default: Date.now,
    expires: 120,
  },
});

const DailyLock = mongoose.model('DailyLock', dailyLockSchema);

export default DailyLock;
