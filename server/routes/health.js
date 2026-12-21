import { Router } from 'express';
import mongoose from 'mongoose';
import { checkJudgeHealth } from '../services/judge.js';
import { isRedisReady } from '../services/redis.js';
import { getSystemSettings } from '../services/systemState.js';

export const healthRouter = Router();
export const readyRouter = Router();

// Fast liveness probe (never hits external dependencies)
healthRouter.get('/', (_req, res) => {
  return res.status(200).json({
    ok: true,
    status: 'alive',
    service: 'gridlok-server',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Readiness probe (checks MongoDB, Redis, and Judge0)
readyRouter.get('/', async (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const redisEnabled = Boolean((process.env.REDIS_URL || '').trim());
  const redisOk = !redisEnabled || isRedisReady();

  const [judge, settings] = await Promise.all([
    checkJudgeHealth(),
    dbConnected ? getSystemSettings().catch(() => null) : Promise.resolve(null),
  ]);

  const ready = dbConnected && redisOk && judge.ok && !judge.circuitOpen;

  return res.status(ready ? 200 : 503).json({
    ok: ready,
    status: ready ? 'ready' : 'degraded',
    checks: {
      database: dbConnected ? 'connected' : 'disconnected',
      redis: redisEnabled ? (redisOk ? 'connected' : 'disconnected') : 'disabled',
      judge0: judge.ok ? 'reachable' : 'unreachable',
      judgeCircuitOpen: Boolean(judge.circuitOpen),
      maintenanceMode: Boolean(settings?.maintenanceMode),
    },
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export default healthRouter;
