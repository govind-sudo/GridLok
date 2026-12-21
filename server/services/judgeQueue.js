import { Queue, QueueEvents, Worker } from 'bullmq';
import { sendAlert } from './alerts.js';
import { logger } from './logger.js';
import { getRedisClient, isRedisReady } from './redis.js';
import { broadcastSystemStatus, registerJudgeCircuitGetter } from './systemState.js';

export class JudgeBusyError extends Error {
  constructor(message = 'Judge busy, retrying', position = null) {
    super(message);
    this.name = 'JudgeBusyError';
    this.position = position;
    this.statusCode = 503;
  }
}

export class JudgeCircuitOpenError extends Error {
  constructor(message = 'Judge service temporarily paused due to circuit breaker') {
    super(message);
    this.name = 'JudgeCircuitOpenError';
    this.statusCode = 503;
    this.isCircuitOpen = true;
  }
}

export const PRIORITY_MAP = {
  match: 1,
  daily: 2,
  admin: 2,
  practice: 3,
};

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

class JudgeOrchestrator {
  constructor() {
    this.maxConcurrency = Math.max(1, Number(process.env.JUDGE_QUEUE_CONCURRENCY || 6));
    this.maxQueueSize = Math.max(10, Number(process.env.JUDGE0_MAX_QUEUE || 80));
    this.activeCount = 0;
    this.waitingQueue = [];
    this.activeUsers = new Set();

    // Circuit breaker state
    this.failureThreshold = Math.max(2, Number(process.env.JUDGE_CIRCUIT_BREAKER_THRESHOLD || 5));
    this.cooldownMs = Math.max(5000, Number(process.env.JUDGE_CIRCUIT_BREAKER_COOLDOWN_MS || 30000));
    this.consecutiveFailures = 0;
    this.circuitState = 'CLOSED'; // CLOSED | OPEN | HALF_OPEN
    this.openedAt = 0;

    // Metrics buffers
    this.waitTimesMs = [];
    this.execTimesMs = [];
    this.totalJobs = 0;
    this.totalErrors = 0;
    this.httpRequestsTotal = 0;
    this.http5xxTotal = 0;

    // Optional BullMQ handles when Redis is active
    this.bullQueue = null;
    this.bullEvents = null;
    this.bullWorker = null;
    this.executorFn = null;

    registerJudgeCircuitGetter(() => ({
      open: this.isCircuitOpen(),
      state: this.circuitState,
    }));
  }

  setExecutor(fn) {
    this.executorFn = fn;
  }

  initBullMQ(executorFn) {
    this.executorFn = executorFn;
    const redis = getRedisClient();
    if (!redis || !isRedisReady() || this.bullQueue) return false;

    const connection = redis.duplicate({ maxRetriesPerRequest: null });
    this.bullQueue = new Queue('gridlok-judge', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 800 },
        removeOnComplete: 200,
        removeOnFail: 200,
      },
    });
    this.bullEvents = new QueueEvents('gridlok-judge', {
      connection: redis.duplicate({ maxRetriesPerRequest: null }),
    });
    this.bullWorker = new Worker(
      'gridlok-judge',
      async (job) => {
        const started = Date.now();
        const waitMs = Math.max(0, started - (job.timestamp || started));
        this.recordWait(waitMs);
        try {
          const out = await this.executorFn(job.data);
          this.recordSuccess(Date.now() - started);
          return out;
        } catch (err) {
          this.recordInfraFailure(err);
          throw err;
        }
      },
      {
        connection: redis.duplicate({ maxRetriesPerRequest: null }),
        concurrency: this.maxConcurrency,
      }
    );

    logger.info({ concurrency: this.maxConcurrency }, 'BullMQ judge queue initialized');
    return true;
  }

  async close() {
    await Promise.allSettled([
      this.bullWorker ? this.bullWorker.close() : null,
      this.bullEvents ? this.bullEvents.close() : null,
      this.bullQueue ? this.bullQueue.close() : null,
    ]);
    this.bullWorker = null;
    this.bullEvents = null;
    this.bullQueue = null;
  }

  isCircuitOpen() {
    if (this.circuitState === 'OPEN') {
      if (Date.now() - this.openedAt >= this.cooldownMs) {
        this.circuitState = 'HALF_OPEN';
        return false;
      }
      return true;
    }
    return false;
  }

  recordWait(ms) {
    this.waitTimesMs.push(ms);
    if (this.waitTimesMs.length > 500) this.waitTimesMs.shift();
  }

  recordSuccess(execMs) {
    this.execTimesMs.push(execMs);
    if (this.execTimesMs.length > 500) this.execTimesMs.shift();
    const wasOpen = this.circuitState !== 'CLOSED';
    this.consecutiveFailures = 0;
    this.circuitState = 'CLOSED';
    if (wasOpen) {
      broadcastSystemStatus().catch(() => {});
    }
  }

  recordInfraFailure(err) {
    this.totalErrors += 1;
    // Never trip circuit breaker on user code size or validation errors
    if (err?.isUserError) return;
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold && this.circuitState !== 'OPEN') {
      this.circuitState = 'OPEN';
      this.openedAt = Date.now();
      sendAlert('judge_circuit_open', 'Judge0 Circuit Breaker OPEN', {
        consecutiveFailures: this.consecutiveFailures,
        lastError: err?.message,
      }).catch(() => {});
      broadcastSystemStatus().catch(() => {});
    }
  }

  recordHttpRequest(statusCode) {
    this.httpRequestsTotal += 1;
    if (statusCode >= 500) {
      this.http5xxTotal += 1;
    }
  }

  async enqueue({ userId = null, source = 'practice', payload, taskFn }) {
    if (this.isCircuitOpen()) {
      throw new JudgeCircuitOpenError();
    }

    const uidKey = userId ? String(userId) : null;
    const redis = isRedisReady() ? getRedisClient() : null;
    const redisActiveKey = uidKey ? `gridlok:judge:active:${uidKey}` : null;

    if (uidKey) {
      if (redis && redisActiveKey) {
        const acquired = await redis.set(redisActiveKey, '1', 'PX', 35000, 'NX');
        if (!acquired) {
          throw new JudgeBusyError('Another judge job is already running for your account', 1);
        }
      } else if (this.activeUsers.has(uidKey)) {
        throw new JudgeBusyError('Another judge job is already running for your account', 1);
      }
    }

    if (this.waitingQueue.length >= this.maxQueueSize) {
      if (redis && redisActiveKey) await redis.del(redisActiveKey).catch(() => {});
      const pos = this.waitingQueue.length + 1;
      sendAlert('judge_queue_high', 'Judge queue depth exceeded limit', {
        depth: this.waitingQueue.length,
        max: this.maxQueueSize,
      }).catch(() => {});
      throw new JudgeBusyError(`Judge busy, position ${pos} in queue`, pos);
    }

    const alertThreshold = Number(process.env.QUEUE_ALERT_THRESHOLD || 40);
    if (this.waitingQueue.length >= alertThreshold) {
      sendAlert('judge_queue_threshold', 'Judge queue depth alert', {
        depth: this.waitingQueue.length,
        threshold: alertThreshold,
      }).catch(() => {});
    }

    if (uidKey) this.activeUsers.add(uidKey);
    this.totalJobs += 1;

    try {
      // If BullMQ queue is active and pure payload executor is registered
      if (this.bullQueue && this.bullEvents && payload && this.executorFn) {
        const prio = PRIORITY_MAP[source] ?? 3;
        const job = await this.bullQueue.add('judge-run', payload, { priority: prio });
        return await job.waitUntilFinished(this.bullEvents, 30000);
      }

      // Priority in-memory execution queue
      const priority = PRIORITY_MAP[source] ?? 3;
      const enqueuedAt = Date.now();

      return await new Promise((resolve, reject) => {
        const entry = { priority, enqueuedAt, taskFn, resolve, reject };
        if (this.activeCount < this.maxConcurrency) {
          this.dispatchEntry(entry);
        } else {
          // Insert ordered by priority (1 before 2 before 3)
          let insertIdx = this.waitingQueue.findIndex((item) => item.priority > priority);
          if (insertIdx === -1) insertIdx = this.waitingQueue.length;
          this.waitingQueue.splice(insertIdx, 0, entry);
        }
      });
    } finally {
      if (uidKey) this.activeUsers.delete(uidKey);
      if (redis && redisActiveKey) {
        await redis.del(redisActiveKey).catch(() => {});
      }
    }
  }

  dispatchEntry(entry) {
    this.activeCount += 1;
    const startedAt = Date.now();
    this.recordWait(startedAt - entry.enqueuedAt);

    Promise.resolve()
      .then(() => entry.taskFn())
      .then((res) => {
        this.recordSuccess(Date.now() - startedAt);
        entry.resolve(res);
      })
      .catch((err) => {
        this.recordInfraFailure(err);
        entry.reject(err);
      })
      .finally(() => {
        this.activeCount -= 1;
        if (this.waitingQueue.length > 0 && this.activeCount < this.maxConcurrency) {
          const next = this.waitingQueue.shift();
          this.dispatchEntry(next);
        }
      });
  }

  getSnapshot() {
    return {
      queueDepth: this.waitingQueue.length,
      activeJobs: this.activeCount,
      activeUsersCount: this.activeUsers.size,
      maxConcurrency: this.maxConcurrency,
      circuitState: this.circuitState,
      consecutiveFailures: this.consecutiveFailures,
      totalJobs: this.totalJobs,
      totalErrors: this.totalErrors,
      waitMs: {
        p50: percentile(this.waitTimesMs, 50),
        p95: percentile(this.waitTimesMs, 95),
      },
      execMs: {
        p50: percentile(this.execTimesMs, 50),
        p95: percentile(this.execTimesMs, 95),
      },
      httpRequestsTotal: this.httpRequestsTotal,
      http5xxTotal: this.http5xxTotal,
    };
  }

  toPrometheusText() {
    const s = this.getSnapshot();
    const openGauge = s.circuitState === 'OPEN' ? 1 : 0;
    return [
      '# HELP gridlok_judge_queue_depth Current waiting judge jobs',
      '# TYPE gridlok_judge_queue_depth gauge',
      `gridlok_judge_queue_depth ${s.queueDepth}`,
      '# HELP gridlok_judge_active_jobs Currently executing judge jobs',
      '# TYPE gridlok_judge_active_jobs gauge',
      `gridlok_judge_active_jobs ${s.activeJobs}`,
      '# HELP gridlok_judge_circuit_open Whether Judge0 circuit breaker is open (1=open)',
      '# TYPE gridlok_judge_circuit_open gauge',
      `gridlok_judge_circuit_open ${openGauge}`,
      '# HELP gridlok_judge_wait_p95_ms Judge queue wait p95 in ms',
      '# TYPE gridlok_judge_wait_p95_ms gauge',
      `gridlok_judge_wait_p95_ms ${s.waitMs.p95}`,
      '# HELP gridlok_judge_exec_p95_ms Judge execution time p95 in ms',
      '# TYPE gridlok_judge_exec_p95_ms gauge',
      `gridlok_judge_exec_p95_ms ${s.execMs.p95}`,
      '# HELP gridlok_judge_jobs_total Total judge jobs attempted',
      '# TYPE gridlok_judge_jobs_total counter',
      `gridlok_judge_jobs_total ${s.totalJobs}`,
      '# HELP gridlok_judge_errors_total Total judge infrastructure errors',
      '# TYPE gridlok_judge_errors_total counter',
      `gridlok_judge_errors_total ${s.totalErrors}`,
      '# HELP gridlok_http_requests_total Total HTTP requests handled',
      '# TYPE gridlok_http_requests_total counter',
      `gridlok_http_requests_total ${s.httpRequestsTotal}`,
      '# HELP gridlok_http_5xx_total Total HTTP 5xx errors',
      '# TYPE gridlok_http_5xx_total counter',
      `gridlok_http_5xx_total ${s.http5xxTotal}`,
    ].join('\n');
  }
}

export const judgeOrchestrator = new JudgeOrchestrator();
