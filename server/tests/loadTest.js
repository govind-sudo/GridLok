import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const BASE_URL = (process.env.LOAD_BASE_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gridlok';
const VUS = Number(process.env.LOAD_VUS || 200);
const MATCH_PAIRS = Number(process.env.LOAD_MATCH_PAIRS || 60); // 60 matches = 120 players
const JUDGE_BURST_USERS = Number(process.env.LOAD_JUDGE_BURST || 12);

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function parseSetCookies(res) {
  const jar = {};
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const line of list) {
    const [pair] = line.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return jar;
}

function formatCookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, options);
    const bodyText = await res.text().catch(() => '');
    return {
      ok: res.ok,
      status: res.status,
      ms: performance.now() - start,
      res,
      bodyText,
    };
  } catch (err) {
    return { ok: false, status: 0, error: err.message, ms: performance.now() - start };
  }
}

async function runBatch(concurrency, totalRequests, fn) {
  const latencies = [];
  const statuses = {};
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const cur = nextIdx++;
      if (cur >= totalRequests) break;
      const r = await fn(cur);
      latencies.push(r.ms);
      statuses[r.status] = (statuses[r.status] || 0) + 1;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    count: totalRequests,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: Math.round(Math.max(0, ...latencies) * 100) / 100,
    statuses,
  };
}

async function main() {
  await mongoose.connect(MONGO_URI);
  const testPrefix = `load_${Date.now().toString().slice(-5)}`;
  const password = 'Password123!';
  const createdIds = [];
  let adminDoc = null;

  try {
    // Prepare realistic verified users + 1 admin account for /metrics polling
    const userDocs = [];
    for (let i = 0; i < VUS; i += 1) {
      userDocs.push({
        username: `${testPrefix}_${i}`,
        email: `${testPrefix}_${i}@gridlok.test`,
        password,
        role: i === 0 ? 'admin' : 'user',
        emailVerified: true,
        legalAcceptedAt: new Date(),
        ratings: { blitz: 1200, rapid: 1200, classic: 1200 },
      });
    }
    const inserted = await User.insertMany(userDocs);
    for (const u of inserted) createdIds.push(u._id);
    adminDoc = inserted[0];

    // Pre-hash password once via save for login, or update all passwords with bcrypt hash
    const adminRec = await User.findById(adminDoc._id);
    adminRec.password = password;
    await adminRec.save();
    await User.updateMany(
      { _id: { $in: createdIds } },
      { $set: { password: adminRec.password } }
    );

    const sampleProblem = await Problem.findOne({ isActive: { $ne: false } }).lean();
    if (!sampleProblem) throw new Error('No active problem found in database');

    console.log(`[loadTest] Logging in ${VUS} users with real httpOnly cookies + CSRF...`);
    const sessions = [];
    const loginLatencies = [];
    const loginStatuses = {};

    // Stagger login pool (concurrency 40 to respect connection sanity while measuring cookie auth)
    await runBatch(40, VUS, async (i) => {
      const r = await timedFetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.10.${Math.floor(i / 250)}.${(i % 250) + 1}` },
        body: JSON.stringify({ email: `${testPrefix}_${i}@gridlok.test`, password }),
      });
      loginLatencies.push(r.ms);
      loginStatuses[r.status] = (loginStatuses[r.status] || 0) + 1;
      if (r.ok && r.res) {
        const jar = parseSetCookies(r.res);
        sessions[i] = {
          idx: i,
          id: String(inserted[i]._id),
          jar,
          cookieHeader: formatCookieHeader(jar),
          csrf: jar.gridlok_csrf || '',
        };
      }
      return r;
    });

    const validSessions = sessions.filter(Boolean);
    const adminSession = validSessions[0];
    console.log(`[loadTest] Logged-in sessions ready: ${validSessions.length}/${VUS}`);

    // 1. Authenticated Leaderboard + Daily Start/Today Burst across 200 concurrent VUs
    const dailyBurstResult = await runBatch(Math.min(VUS, validSessions.length), validSessions.length * 2, (i) => {
      const s = validSessions[i % validSessions.length];
      if (i % 3 === 0) {
        return timedFetch(`${BASE_URL}/api/daily/start`, {
          method: 'POST',
          headers: {
            Cookie: s.cookieHeader,
            'x-csrf-token': s.csrf,
            'Content-Type': 'application/json',
          },
          body: '{}',
        });
      }
      const url = i % 3 === 1 ? `${BASE_URL}/api/leaderboard?timeControl=rapid` : `${BASE_URL}/api/daily/today`;
      return timedFetch(url, { headers: { Cookie: s.cookieHeader } });
    });

    // 2. 60 Concurrent Matches (120 Authenticated Sockets) connecting & syncing + queue heartbeat
    const socketDelays = [];
    const activeSockets = [];
    const targetSockets = Math.min(MATCH_PAIRS * 2, validSessions.length);

    await Promise.all(
      validSessions.slice(0, targetSockets).map((s) =>
        new Promise((resolve) => {
          const started = performance.now();
          const sock = ioClient(BASE_URL, {
            extraHeaders: { Cookie: s.cookieHeader },
            transports: ['websocket'],
            reconnection: false,
            timeout: 8000,
          });
          sock.once('connect', () => {
            socketDelays.push(performance.now() - started);
            activeSockets.push(sock);
            resolve();
          });
          sock.once('connect_error', () => {
            sock.close();
            resolve();
          });
          setTimeout(() => resolve(), 8000);
        })
      )
    );

    const createdMatchIds = [];
    const targetMatchSockets = activeSockets.slice(0, Math.min(MATCH_PAIRS, activeSockets.length));
    const matchFoundLatencies = [];

    // Spin up 60 simulated matches + live anti-cheat telemetry burst
    await Promise.all(
      targetMatchSockets.map((sock) =>
        new Promise((resolve) => {
          const started = performance.now();
          const timeout = setTimeout(resolve, 10000);
          sock.once('match:found', ({ matchId }) => {
            clearTimeout(timeout);
            matchFoundLatencies.push(performance.now() - started);
            createdMatchIds.push(matchId);
            resolve();
          });
          sock.emit('match:play_bot', { timeControl: 'blitz' });
        })
      )
    );

    // Wait briefly so matches activate and fire live anti-cheat bursts (0 Mongo writes)
    await new Promise((r) => setTimeout(r, 3300));
    for (let i = 0; i < createdMatchIds.length; i += 1) {
      const sock = targetMatchSockets[i];
      const matchId = createdMatchIds[i];
      if (!sock || !matchId) continue;
      sock.emit('match:anticheat_event', { matchId, type: 'tab_switch', durationMs: 800 });
      sock.emit('match:anticheat_event', { matchId, type: 'large_paste', length: 280 });
    }
    await new Promise((r) => setTimeout(r, 500));

    // 3. Real Judge Path Stress (concurrent authenticated runs w/ correct + wrong code + saturation check)
    const wrongJs = `var ${sampleProblem.functionName} = function() { return 0; };`;
    const judgeLatencies = [];
    const judgeStatuses = {};
    let judgeBusyAtLoad = null;

    for (const waveSize of [2, 6, JUDGE_BURST_USERS]) {
      let sawBusy = false;
      await Promise.all(
        validSessions.slice(0, waveSize).map((s, k) =>
          timedFetch(`${BASE_URL}/api/problems/${sampleProblem._id}/run`, {
            method: 'POST',
            headers: {
              Cookie: s.cookieHeader,
              'x-csrf-token': s.csrf,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ language: 'javascript', code: wrongJs }),
          }).then((r) => {
            judgeLatencies.push(r.ms);
            judgeStatuses[r.status] = (judgeStatuses[r.status] || 0) + 1;
            if (r.status === 503 && r.bodyText?.includes('busy')) {
              sawBusy = true;
            }
            if (k === 0 && r.status === 429) {
              judgeStatuses['429_rate_limit'] = (judgeStatuses['429_rate_limit'] || 0) + 1;
            }
          })
        )
      );
      if (sawBusy && judgeBusyAtLoad === null) {
        judgeBusyAtLoad = waveSize;
      }
      await new Promise((r) => setTimeout(r, 2200));
    }

    // Also confirm concurrency-1 per-user triggers JudgeBusyError on parallel runs
    const sameUserPair = await Promise.all([
      timedFetch(`${BASE_URL}/api/problems/${sampleProblem._id}/run`, {
        method: 'POST',
        headers: {
          Cookie: adminSession.cookieHeader,
          'x-csrf-token': adminSession.csrf,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ language: 'javascript', code: wrongJs }),
      }),
      timedFetch(`${BASE_URL}/api/problems/${sampleProblem._id}/run`, {
        method: 'POST',
        headers: {
          Cookie: adminSession.cookieHeader,
          'x-csrf-token': adminSession.csrf,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ language: 'javascript', code: wrongJs }),
      }),
    ]);

    for (const s of activeSockets) s.close();

    // Read Admin /metrics snapshot
    let metricsSnapshot = null;
    if (adminSession) {
      const mRes = await timedFetch(`${BASE_URL}/metrics`, {
        headers: { Cookie: adminSession.cookieHeader },
      });
      if (mRes.ok) {
        try {
          metricsSnapshot = JSON.parse(mRes.bodyText);
        } catch {
          // ignore
        }
      }
    }

    console.log(JSON.stringify({
      target: BASE_URL,
      vus: VUS,
      authenticatedCookieSessions: validSessions.length,
      loginBenchmark: {
        p50Ms: percentile(loginLatencies, 50),
        p95Ms: percentile(loginLatencies, 95),
        statuses: loginStatuses,
      },
      authenticatedDailyAndLeaderboardBurst: dailyBurstResult,
      authenticatedSocketsConnected: activeSockets.length,
      socketConnectDelay: {
        p50Ms: percentile(socketDelays, 50),
        p95Ms: percentile(socketDelays, 95),
      },
      simulated60Matches: {
        requestedMatches: targetMatchSockets.length,
        createdMatches: createdMatchIds.length,
        antiCheatEventsEmitted: createdMatchIds.length * 2,
        matchFoundP50Ms: percentile(matchFoundLatencies, 50),
        matchFoundP95Ms: percentile(matchFoundLatencies, 95),
      },
      realJudgeRunPath: {
        totalCalls: judgeLatencies.length,
        p50Ms: percentile(judgeLatencies, 50),
        p95Ms: percentile(judgeLatencies, 95),
        statuses: judgeStatuses,
        judgeBusyObservedAtWave: judgeBusyAtLoad,
        sameUserParallelStatuses: sameUserPair.map((r) => r.status),
      },
      serverMetricsSnapshot: metricsSnapshot,
    }, null, 2));
  } finally {
    if (createdIds.length > 0) {
      await Match.deleteMany({ 'players.user': { $in: createdIds } }).catch(() => {});
      await User.deleteMany({ _id: { $in: createdIds } }).catch(() => {});
    }
    await mongoose.disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Realistic load test error:', err);
  process.exit(1);
});
