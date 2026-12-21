import crypto from 'crypto';
import os from 'os';
import mongoose from 'mongoose';
import { logger } from './logger.js';
import { getRedisClient, isRedisReady } from './redis.js';

export const INSTANCE_ID = `${os.hostname()}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;

const singleInstanceLockSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  instanceId: { type: String, required: true },
  hostname: { type: String, required: true },
  pid: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
});

const InstanceLock =
  mongoose.models.InstanceLock || mongoose.model('InstanceLock', singleInstanceLockSchema);

let heartbeatTimer = null;

function isPidAliveLocally(hostname, pid) {
  if (hostname !== os.hostname()) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function enforceInstanceMode() {
  const configuredCount = Math.max(1, Number(process.env.INSTANCE_COUNT || 1));

  if (isRedisReady()) {
    const redis = getRedisClient();
    await redis.set(`gridlok:instance:${INSTANCE_ID}`, JSON.stringify({
      instanceId: INSTANCE_ID,
      pid: process.pid,
      startedAt: Date.now(),
    }), 'EX', 25);

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      const client = getRedisClient();
      if (client) {
        client.expire(`gridlok:instance:${INSTANCE_ID}`, 25).catch(() => {});
      }
    }, 8000);
    heartbeatTimer.unref?.();
    return { mode: 'multi-redis', instanceId: INSTANCE_ID };
  }

  // Without Redis, refuse if operator explicitly configured multi-instance scaling
  if (configuredCount > 1) {
    throw new Error(
      `Multi-instance mode (INSTANCE_COUNT=${configuredCount}) requires REDIS_URL to be connected. Refusing to start unsafe second instance without Redis.`
    );
  }

  // Enforce exclusive single-instance MongoDB lock when running without Redis
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 15000);
  const lockId = 'single-instance-primary';

  const existing = await InstanceLock.findById(lockId).lean();
  if (existing && existing.expiresAt > now && existing.instanceId !== INSTANCE_ID) {
    if (isPidAliveLocally(existing.hostname, existing.pid)) {
      throw new Error(
        `Refusing to start second server instance (${INSTANCE_ID}) without Redis: active lock held by ${existing.instanceId}. Set REDIS_URL for multi-instance mode.`
      );
    }
  }

  await InstanceLock.findByIdAndUpdate(
    lockId,
    {
      $set: {
        instanceId: INSTANCE_ID,
        hostname: os.hostname(),
        pid: process.pid,
        expiresAt: leaseUntil,
      },
    },
    { upsert: true, new: true }
  );

  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    InstanceLock.updateOne(
      { _id: lockId, instanceId: INSTANCE_ID },
      { $set: { expiresAt: new Date(Date.now() + 15000) } }
    ).catch((err) => logger.warn({ err: err.message }, 'Instance lock heartbeat failed'));
  }, 5000);
  heartbeatTimer.unref?.();

  logger.info({ instanceId: INSTANCE_ID }, 'Single-instance lock acquired (Redis disabled)');
  return { mode: 'single-instance', instanceId: INSTANCE_ID };
}

export async function releaseInstanceLock() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  try {
    const redis = getRedisClient();
    if (redis) {
      await redis.del(`gridlok:instance:${INSTANCE_ID}`);
    }
  } catch {
    // Ignore cleanup errors
  }

  try {
    if (mongoose.connection.readyState === 1) {
      await InstanceLock.deleteOne({ _id: 'single-instance-primary', instanceId: INSTANCE_ID });
    }
  } catch {
    // Ignore cleanup errors
  }
}
