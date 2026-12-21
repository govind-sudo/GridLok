import mongoose from 'mongoose';

const dailyAuditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['schedule', 'update', 'remove', 'reorder', 'emergency_replace', 'auto_fill'],
      required: true,
    },
    dateKey: {
      type: String,
      default: '',
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      default: null,
    },
    details: {
      type: String,
      default: '',
    },
    reason: {
      type: String,
      default: '',
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

dailyAuditLogSchema.index({ createdAt: -1 });

const DailyAuditLog = mongoose.model('DailyAuditLog', dailyAuditLogSchema);

export default DailyAuditLog;
