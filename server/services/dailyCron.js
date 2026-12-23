import cron from 'node-cron';
import { IST_TIMEZONE } from '../../config/istTime.js';
import Match from '../models/Match.js';
import User from '../models/User.js';
import { getAtlasStorageUsage } from './db.js';
import { logger } from './logger.js';
import { runDailyRollover, setDailyIo } from './dailyService.js';

let scheduledTask = null;

export async function pruneOldMatchBlobs() {
  const days = Math.max(14, Number(process.env.MATCH_RETENTION_DAYS || 90));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const res = await Match.updateMany(
    {
      status: { $in: ['finished', 'voided'] },
      createdAt: { $lte: cutoff },
      $or: [
        { 'antiCheatEvents.0': { $exists: true } },
        { 'submissions.0': { $exists: true } },
      ],
    },
    {
      $set: {
        antiCheatEvents: [],
        submissions: [],
      },
    }
  );
  if ((res.modifiedCount || 0) > 0) {
    logger.info({ prunedMatches: res.modifiedCount, days }, 'Pruned heavy code/telemetry arrays from old matches');
  }
  return res.modifiedCount || 0;
}

export async function anonymizeExpiredAccounts() {
  const now = new Date();
  const expired = await User.find({
    deletedAt: { $ne: null },
    anonymizeAfter: { $lte: now },
    username: { $not: /^deleted_/ },
  }).select('_id');

  if (expired.length === 0) return 0;

  let count = 0;
  for (const u of expired) {
    const anonSuffix = String(u._id).slice(-10);
    await User.updateOne(
      { _id: u._id },
      {
        $set: {
          username: `deleted_${anonSuffix}`,
          email: `deleted_${anonSuffix}@anonymized.gridlok.local`,
          password: `DELETED_${anonSuffix}_${Date.now()}`,
          googleId: null,
          totpSecret: '',
          totpEnabled: false,
          refreshTokenHash: '',
          emailVerified: false,
        },
      }
    );
    count += 1;
  }

  logger.info({ anonymizedCount: count }, 'Anonymized expired deleted user accounts');
  return count;
}

export async function initDailyCron(io) {
  setDailyIo(io);

  // Catch up on startup (e.g., restart at 00:03 IST)
  try {
    await runDailyRollover({ useLock: true });
    await anonymizeExpiredAccounts();
  } catch (err) {
    logger.error({ err: err.message }, 'Initial daily rollover catch-up failed');
  }

  if (scheduledTask) {
    scheduledTask.stop();
  }

  // Schedule midnight IST (00:00:00 Asia/Kolkata)
  scheduledTask = cron.schedule(
    '0 0 * * *',
    () => {
      runDailyRollover({ useLock: true }).catch((err) => {
        logger.error({ err: err.message }, 'Scheduled daily rollover failed');
      });
      anonymizeExpiredAccounts().catch((err) => {
        logger.error({ err: err.message }, 'Daily account anonymization failed');
      });
      pruneOldMatchBlobs().catch((err) => {
        logger.error({ err: err.message }, 'Daily old match prune failed');
      });
      getAtlasStorageUsage({ force: true }).catch(() => {});
    },
    { timezone: IST_TIMEZONE }
  );

  logger.info({ timezone: IST_TIMEZONE }, 'Daily challenge cron initialized');
}

export function stopDailyCron() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
