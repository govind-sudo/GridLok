import crypto from 'crypto';
import http from 'http';
import compression from 'compression';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { healthRouter, readyRouter } from './routes/health.js';
import metricsRouter from './routes/metrics.js';
import authRouter from './routes/auth.js';
import problemsRouter from './routes/problems.js';
import matchesRouter from './routes/matches.js';
import leaderboardRouter from './routes/leaderboard.js';
import adminRouter from './routes/admin.js';
import adminDailyRouter from './routes/adminDaily.js';
import dailyRouter from './routes/daily.js';
import usersRouter from './routes/users.js';
import challengesRouter from './routes/challenges.js';
import reportsRouter from './routes/reports.js';
import systemRouter from './routes/system.js';
import {
  buildStrictCspOptions,
  csrfProtection,
  ensureCsrfCookieMiddleware,
  sanitizeNoSqlMiddleware,
} from './middleware/security.js';
import { connectDB } from './services/db.js';
import { closeEmailQueue, initEmailQueue } from './services/emailService.js';
import { enforceInstanceMode, releaseInstanceLock } from './services/instanceGuard.js';
import { judgeOrchestrator, submitToJudgeWithRetry } from './services/judge.js';
import { logger } from './services/logger.js';
import {
  finishAllActiveMatchesOnShutdown,
  recoverActiveMatchesOnBoot,
} from './services/matchManager.js';
import { closeRedis, initRedis } from './services/redis.js';
import { captureServerException, initServerSentry } from './services/sentry.js';
import { initDailyCron, stopDailyCron } from './services/dailyCron.js';
import { initSocket, stopSocketSweep } from './services/socket.js';

dotenv.config();

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const domainOrigin = process.env.DOMAIN ? `https://${process.env.DOMAIN.trim()}` : '';
const rawOrigins = process.env.CLIENT_URL || domainOrigin || 'http://localhost:5173';
const ALLOWED_ORIGINS = rawOrigins
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!process.env.JWT_SECRET) {
  logger.warn('JWT_SECRET is not set in environment variables');
}

const app = express();
const server = http.createServer(app);
initServerSentry(app);

app.set('trust proxy', 1);
app.use(compression());
app.use(helmet(buildStrictCspOptions()));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '128kb' }));
app.use(sanitizeNoSqlMiddleware);

app.use((req, res, next) => {
  const reqId = req.headers['x-request-id'] || crypto.randomUUID();
  req.reqId = reqId;
  res.setHeader('X-Request-Id', reqId);
  const start = Date.now();
  res.on('finish', () => {
    judgeOrchestrator.recordHttpRequest(res.statusCode);
    logger.info(
      {
        reqId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      },
      'http_request'
    );
  });
  next();
});

app.use('/health', healthRouter);
app.use('/api/health', healthRouter);
app.use('/ready', readyRouter);
app.use('/api/ready', readyRouter);
app.use('/metrics', metricsRouter);
app.use('/api/metrics', metricsRouter);

app.use(ensureCsrfCookieMiddleware);
app.use('/api', csrfProtection);

app.use('/api/auth', authRouter);
app.use('/api/problems', problemsRouter);
app.use('/api/matches', matchesRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/daily', dailyRouter);
app.use('/api/admin/daily', adminDailyRouter);
app.use('/api/admin', adminRouter);
app.use('/api/users', usersRouter);
app.use('/api/challenges', challengesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/system', systemRouter);

app.use((err, req, res, _next) => {
  captureServerException(err, { reqId: req.reqId, path: req.originalUrl });
  logger.error({ reqId: req.reqId, err: err.message }, 'Unhandled express error');
  if (err.message === 'Origin not allowed by CORS') {
    return res.status(403).json({ message: 'CORS origin denied' });
  }
  return res.status(err.statusCode || 500).json({ message: 'Internal server error' });
});

let io = null;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.warn('Forced exit after shutdown timeout');
    process.exit(0);
  }, 3000);
  forceExitTimer.unref();

  try {
    stopSocketSweep();
    stopDailyCron();
    if (mongoose.connection.readyState === 1) {
      await finishAllActiveMatchesOnShutdown();
    }
    await judgeOrchestrator.close();
    await closeEmailQueue();
    await releaseInstanceLock();
    if (io) {
      await new Promise((resolve) => io.close(() => resolve()));
    }
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
    await closeRedis();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    logger.info('Graceful shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error({ err: err.message }, 'Error during shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.once('SIGUSR2', () => shutdown('SIGUSR2'));

async function startServer() {
  try {
    await connectDB(MONGO_URI);
    await initRedis();
    const instanceState = await enforceInstanceMode();
    initEmailQueue();
    judgeOrchestrator.initBullMQ(submitToJudgeWithRetry);
    io = initSocket(server, ALLOWED_ORIGINS);
    await recoverActiveMatchesOnBoot();
    await initDailyCron(io);
    server.listen(PORT, () => {
      logger.info({ port: PORT, origins: ALLOWED_ORIGINS, ...instanceState }, 'GridLok server running');
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Failed to start server');
    await releaseInstanceLock().catch(() => {});
    process.exit(1);
  }
}

startServer();
