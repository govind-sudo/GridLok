import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';
import { sendAlert } from './alerts.js';
import { logger } from './logger.js';

let cachedStorage = { data: null, fetchedAt: 0 };

const WRITE_COMMANDS = new Set(['insert', 'update', 'findAndModify', 'findandmodify', 'delete']);
const READ_COMMANDS = new Set(['find', 'aggregate', 'count', 'distinct']);

const opScopeStorage = new AsyncLocalStorage();
const opEvents = []; // { ts, type: 'read'|'write', cmd, col }
let totalOpsCount = 0;
let totalWritesCount = 0;
let totalReadsCount = 0;
let peakOpsPerSecObserved = 0;
let monitoringAttached = false;

function pruneOldEvents(now) {
  const cutoff = now - 60000;
  while (opEvents.length > 0 && opEvents[0].ts < cutoff) {
    opEvents.shift();
  }
}

function attachCommandMonitor(conn) {
  if (monitoringAttached) return;
  const client = conn?.connection?.getClient?.();
  if (!client || typeof client.on !== 'function') return;
  monitoringAttached = true;

  client.on('commandStarted', (event) => {
    const cmd = event.commandName;
    let opType = null;
    if (WRITE_COMMANDS.has(cmd)) opType = 'write';
    else if (READ_COMMANDS.has(cmd)) opType = 'read';
    else return;

    const col = String(event.command?.[cmd] || 'unknown');
    const now = Date.now();
    opEvents.push({ ts: now, type: opType, cmd, col });
    totalOpsCount += 1;
    if (opType === 'write') totalWritesCount += 1;
    else totalReadsCount += 1;

    pruneOldEvents(now);

    const secCutoff = now - 1000;
    let secOps = 0;
    for (let i = opEvents.length - 1; i >= 0; i -= 1) {
      if (opEvents[i].ts < secCutoff) break;
      secOps += 1;
    }
    if (secOps > peakOpsPerSecObserved) {
      peakOpsPerSecObserved = secOps;
    }

    const budget = Math.max(10, Number(process.env.OPS_BUDGET || 100));
    if (secOps >= budget * 0.7) {
      logger.warn({ opsPerSec: secOps, budget }, 'MongoDB ops/sec crossed 70% of OPS_BUDGET');
      sendAlert('mongo_ops_budget_70', 'MongoDB ops/sec crossed 70% of budget', {
        opsPerSec: secOps,
        budget,
        usagePct: Math.round((secOps / budget) * 1000) / 10,
      }).catch(() => {});
    }

    const scope = opScopeStorage.getStore();
    if (scope) {
      scope.total += 1;
      if (opType === 'write') scope.writes += 1;
      else scope.reads += 1;
      const key = `${col}.${cmd}`;
      scope.byCmdCol[key] = (scope.byCmdCol[key] || 0) + 1;
    }
  });
}

export function getMongoOpsMetrics() {
  const now = Date.now();
  pruneOldEvents(now);
  const secCutoff = now - 1000;
  let opsPerSec = 0;
  let writesPerSec = 0;
  let readsPerSec = 0;

  for (let i = opEvents.length - 1; i >= 0; i -= 1) {
    if (opEvents[i].ts < secCutoff) break;
    opsPerSec += 1;
    if (opEvents[i].type === 'write') writesPerSec += 1;
    else readsPerSec += 1;
  }

  const budgetPerSec = Math.max(10, Number(process.env.OPS_BUDGET || 100));
  const usagePct = Math.round((opsPerSec / budgetPerSec) * 1000) / 10;

  return {
    opsPerSec,
    writesPerSec,
    readsPerSec,
    peakOpsPerSec: Math.max(peakOpsPerSecObserved, opsPerSec),
    opsLast60s: opEvents.length,
    totalOps: totalOpsCount,
    totalWrites: totalWritesCount,
    totalReads: totalReadsCount,
    budgetPerSec,
    usagePct,
    overThreshold70: opsPerSec >= budgetPerSec * 0.7,
  };
}

export function resetPeakMongoOps() {
  peakOpsPerSecObserved = 0;
}

export async function runWithMongoOpCounter(label, fn) {
  const scope = { label, total: 0, reads: 0, writes: 0, byCmdCol: {} };
  const result = await opScopeStorage.run(scope, fn);
  return { result, mongoOps: scope };
}

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  const maxPoolSize = Math.max(2, Number(process.env.MONGO_MAX_POOL_SIZE || 8));
  const conn = await mongoose.connect(uri, {
    maxPoolSize,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 20000,
    monitorCommands: true,
  });
  attachCommandMonitor(conn);
  console.log(`MongoDB connected: ${conn.connection.host} (maxPoolSize=${maxPoolSize})`);
  return conn;
}

export async function getAtlasStorageUsage({ force = false } = {}) {
  if (mongoose.connection.readyState !== 1) return null;
  if (!force && cachedStorage.data && Date.now() - cachedStorage.fetchedAt < 60000) {
    return cachedStorage.data;
  }

  try {
    const stats = await mongoose.connection.db.stats();
    const toMb = (bytes) => Math.round(((bytes || 0) / (1024 * 1024)) * 100) / 100;
    const dataSizeMb = toMb(stats.dataSize);
    const indexSizeMb = toMb(stats.indexSize);
    const storageSizeMb = toMb(stats.storageSize);
    const totalUsedMb = Math.round((dataSizeMb + indexSizeMb) * 100) / 100;
    const quotaMb = Math.max(64, Number(process.env.ATLAS_QUOTA_MB || 512));
    const usagePct = Math.round((totalUsedMb / quotaMb) * 1000) / 10;
    const overThreshold80 = usagePct >= 80;

    if (overThreshold80) {
      logger.warn({ totalUsedMb, quotaMb, usagePct }, 'MongoDB Atlas storage crossed 80% threshold');
      sendAlert('atlas_storage_high', 'MongoDB storage reached >= 80% of quota', {
        totalUsedMb,
        quotaMb,
        usagePct,
      }).catch(() => {});
    }

    const payload = {
      dataSizeMb,
      indexSizeMb,
      storageSizeMb,
      totalUsedMb,
      quotaMb,
      usagePct,
      overThreshold80,
      collections: stats.collections ?? 0,
    };
    cachedStorage = { data: payload, fetchedAt: Date.now() };
    return payload;
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed reading MongoDB db.stats()');
    return null;
  }
}
