import SystemSetting from '../models/SystemSetting.js';

let cachedSettings = null;
let cachedAt = 0;
let ioRef = null;
let circuitStateGetter = () => ({ open: false });

export function setSystemIo(io) {
  ioRef = io;
}

export function registerJudgeCircuitGetter(fn) {
  circuitStateGetter = fn;
}

export async function getSystemSettings() {
  const now = Date.now();
  if (cachedSettings && now - cachedAt < 10_000) {
    return cachedSettings;
  }
  let doc = await SystemSetting.findOne({ key: 'global' }).lean();
  if (!doc) {
    try {
      doc = (await SystemSetting.create({ key: 'global' })).toObject();
    } catch {
      doc = await SystemSetting.findOne({ key: 'global' }).lean();
    }
  }
  cachedSettings = doc || {
    maintenanceMode: false,
    maintenanceMessage: 'Scheduled maintenance is active.',
    announcement: { enabled: false, message: '', variant: 'info' },
  };
  cachedAt = now;
  return cachedSettings;
}

export async function updateSystemSettings(patch = {}, adminUserId = null) {
  const updated = await SystemSetting.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...patch, updatedBy: adminUserId } },
    { upsert: true, new: true }
  ).lean();
  cachedSettings = updated;
  cachedAt = Date.now();

  if (ioRef) {
    ioRef.emit('system:status', await getPublicSystemState());
  }
  return updated;
}

export async function getPublicSystemState() {
  const s = await getSystemSettings();
  const circuit = circuitStateGetter();
  return {
    maintenanceMode: Boolean(s.maintenanceMode),
    maintenanceMessage: s.maintenanceMessage || '',
    announcement: s.announcement || { enabled: false, message: '', variant: 'info' },
    judgeCircuitOpen: Boolean(circuit.open),
    judgeBanner: circuit.open
      ? 'Judge execution service is temporarily degraded. Ranked queues are paused.'
      : '',
  };
}

export async function broadcastSystemStatus() {
  if (!ioRef) return;
  ioRef.emit('system:status', await getPublicSystemState());
}
