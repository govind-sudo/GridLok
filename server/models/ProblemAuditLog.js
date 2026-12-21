import mongoose from 'mongoose';

const problemAuditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        'create_draft',
        'update_draft',
        'self_test',
        'publish',
        'publish_and_schedule',
        'edit_published',
        'disable',
        'enable',
        'delete_draft',
        'rollback',
        'bulk_import',
      ],
      required: true,
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Problem',
      default: null,
    },
    slug: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      default: '',
    },
    details: {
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

problemAuditLogSchema.index({ createdAt: -1 });
problemAuditLogSchema.index({ problemId: 1, createdAt: -1 });

const ProblemAuditLog = mongoose.model('ProblemAuditLog', problemAuditLogSchema);

export default ProblemAuditLog;
