import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    maintenanceMessage: {
      type: String,
      default: 'Scheduled maintenance is active. New ranked queues are temporarily paused.',
    },
    announcement: {
      enabled: { type: Boolean, default: false },
      message: { type: String, default: '' },
      variant: {
        type: String,
        enum: ['info', 'warning', 'success'],
        default: 'info',
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const SystemSetting = mongoose.model('SystemSetting', systemSettingSchema);

export default SystemSetting;
