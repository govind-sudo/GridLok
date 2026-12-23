import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import Match from '../models/Match.js';
import Problem from '../models/Problem.js';
import User from '../models/User.js';
import { invalidateAuthUserCache, requireAuth } from '../middleware/auth.js';
import { connectDB } from '../services/db.js';
import {
  appendLiveAntiCheatEvent,
  getLiveAntiCheatEvents,
  getLiveMatchState,
  initLiveMatchState,
  mutateLiveMatchState,
} from '../services/matchStateStore.js';
import {
  finishAllActiveMatchesOnShutdown,
  initMatchManager,
  recoverActiveMatchesOnBoot,
} from '../services/matchManager.js';
import { closeRedis, initRedis } from '../services/redis.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gridlok';
const JWT_SECRET = process.env.JWT_SECRET || 'chaos-test-secret';

async function waitForTcpPort(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await new Promise((resolve) => {
      const sock = net.createConnection({ host: '127.0.0.1', port });
      sock.once('connect', () => {
        sock.destroy();
        resolve(true);
      });
      sock.once('error', () => {
        sock.destroy();
        resolve(false);
      });
    });
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for port ${port}`);
}

async function waitForHttpOk(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function stopChild(child, sig = 'SIGTERM') {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) return resolve();
    const t = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(t);
      resolve();
    });
    child.kill(sig);
  });
}

function invokeRequireAuth(token) {
  return new Promise((resolve) => {
    let status = 200;
    let body = null;
    const req = {
      cookies: {},
      headers: { authorization: `Bearer ${token}` },
      originalUrl: '/api/test',
    };
    const res = {
      status(c) {
        status = c;
        return this;
      },
      json(b) {
        body = b;
        resolve({ status, body, allowed: false });
        return b;
      },
    };
    requireAuth(req, res, () => resolve({ status: 200, user: req.user, allowed: true }));
  });
}

test('Auth cache: password reset and admin ban invalidate cached requireAuth immediately (zero TTL stale window)', async () => {
  await connectDB(MONGO_URI);
  const suffix = Date.now().toString().slice(-6);
  const [uReset, uBan] = await User.create([
    {
      username: `ac_rst_${suffix}`,
      email: `ac_rst_${suffix}@gridlok.test`,
      password: 'Password123!',
      emailVerified: true,
      legalAcceptedAt: new Date(),
    },
    {
      username: `ac_ban_${suffix}`,
      email: `ac_ban_${suffix}@gridlok.test`,
      password: 'Password123!',
      emailVerified: true,
      legalAcceptedAt: new Date(),
    },
  ]);

  try {
    const tokenReset = jwt.sign({ id: uReset._id, tv: 0 }, JWT_SECRET, { expiresIn: '1h' });
    const tokenBan = jwt.sign({ id: uBan._id, tv: 0 }, JWT_SECRET, { expiresIn: '1h' });

    // Warm the 20s auth cache
    const warm1 = await invokeRequireAuth(tokenReset);
    const warm2 = await invokeRequireAuth(tokenBan);
    assert.equal(warm1.allowed, true);
    assert.equal(warm2.allowed, true);

    // 1. Simulate password reset (increments tokenVersion + invalidates cache immediately)
    await User.updateOne({ _id: uReset._id }, { $inc: { tokenVersion: 1 } });
    await invalidateAuthUserCache(uReset._id);

    const afterReset = await invokeRequireAuth(tokenReset);
    assert.equal(afterReset.allowed, false);
    assert.equal(afterReset.status, 401);

    // 2. Simulate admin ban (sets isBanned + increments tokenVersion + invalidates cache immediately)
    await User.updateOne({ _id: uBan._id }, { $set: { isBanned: true }, $inc: { tokenVersion: 1 } });
    await invalidateAuthUserCache(uBan._id);

    const afterBan = await invokeRequireAuth(tokenBan);
    assert.equal(afterBan.allowed, false);
    assert.equal(afterBan.status, 403);
  } finally {
    await User.deleteMany({ _id: { $in: [uReset._id, uBan._id] } }).catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }
});

test('Chaos (a, b, c): Redis AOF restart resumes match, Redis wipe/partial voids safely, and API SIGKILL recovers', { timeout: 45000 }, async (t) => {
  if (!fs.existsSync('/usr/bin/redis-server')) {
    t.skip('redis-server binary not installed');
    return;
  }

  const redisPort = 6405;
  const redisUrl = `redis://127.0.0.1:${redisPort}`;
  const aofDir = '/tmp/gridlok-chaos-aof';
  fs.rmSync(aofDir, { recursive: true, force: true });
  fs.mkdirSync(aofDir, { recursive: true });

  const startRedis = () => spawn('/usr/bin/redis-server', [
    '--port', String(redisPort),
    '--dir', aofDir,
    '--appendonly', 'yes',
    '--appendfsync', 'always',
  ], { stdio: 'ignore' });

  let redisProc = startRedis();
  await waitForTcpPort(redisPort);

  process.env.REDIS_URL = redisUrl;
  await connectDB(MONGO_URI);
  await initRedis();

  const emittedEvents = [];
  initMatchManager({
    to(room) {
      return {
        emit(evt, payload) {
          emittedEvents.push({ room, evt, payload });
        },
      };
    },
  });

  const suffix = Date.now().toString().slice(-5);
  let users = [];
  let matches = [];
  let apiProc = null;

  try {
    users = await User.create([
      {
        username: `ch_a_${suffix}`,
        email: `ch_a_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        legalAcceptedAt: new Date(),
        ratings: { blitz: 1250, rapid: 1200, classic: 1200 },
      },
      {
        username: `ch_b_${suffix}`,
        email: `ch_b_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        legalAcceptedAt: new Date(),
        ratings: { blitz: 1250, rapid: 1200, classic: 1200 },
      },
    ]);

    const probs = await Problem.find({ isActive: { $ne: false } }).limit(2).select('_id').lean();
    assert.ok(probs.length >= 1);

    // ---- Scenario (a): Redis Restart Mid-Match with AOF ----
    const matchA = await Match.create({
      players: [
        { user: users[0]._id, username: users[0].username, ratingBefore: 1250, ratingAfter: 1250 },
        { user: users[1]._id, username: users[1].username, ratingBefore: 1250, ratingAfter: 1250 },
      ],
      problems: probs.map((p) => p._id),
      timeControl: 'blitz',
      isRated: true,
      status: 'active',
      startedAt: new Date(Date.now() - 10000),
      endsAt: new Date(Date.now() + 290000),
    });
    matches.push(matchA._id);

    await initLiveMatchState(matchA);
    await mutateLiveMatchState(matchA._id, (live) => {
      live.players[0].score = 2;
      live.players[0].solvedProblems.push({ problem: String(probs[0]._id), solvedAtMs: 5000 });
    });
    await appendLiveAntiCheatEvent(matchA._id, { user: String(users[0]._id), type: 'tab_switch', durationMs: 1100 });

    // Restart Redis server mid-match
    await closeRedis();
    await stopChild(redisProc, 'SIGTERM');
    redisProc = startRedis();
    await waitForTcpPort(redisPort);
    await initRedis();

    const recA = await recoverActiveMatchesOnBoot();
    assert.equal(recA.recovered >= 1, true);
    const liveAfterRestart = await getLiveMatchState(matchA._id);
    const acAfterRestart = await getLiveAntiCheatEvents(matchA._id);
    assert.equal(liveAfterRestart.players[0].score, 2);
    assert.equal(acAfterRestart.length, 1);

    // Finish cleanup of matchA cleanly so it doesn't interfere with Scenario (b)
    await Match.updateOne({ _id: matchA._id }, { $set: { status: 'finished' } });

    // ---- Scenario (b): Wipe / Partial Redis Mid-Match -> Must Void With Zero Elo Change ----
    const matchB = await Match.create({
      players: [
        { user: users[0]._id, username: users[0].username, ratingBefore: 1250, ratingAfter: 1250 },
        { user: users[1]._id, username: users[1].username, ratingBefore: 1250, ratingAfter: 1250 },
      ],
      problems: probs.map((p) => p._id),
      timeControl: 'blitz',
      isRated: true,
      status: 'active',
      startedAt: new Date(Date.now() - 10000),
      endsAt: new Date(Date.now() + 290000),
    });
    matches.push(matchB._id);

    await initLiveMatchState(matchB);
    // Wipe Redis completely
    const rawRedis = new Redis(redisUrl);
    await rawRedis.flushall();
    await rawRedis.quit();

    emittedEvents.length = 0;
    const recB = await recoverActiveMatchesOnBoot();
    assert.equal(recB.voided >= 1, true);

    const voidedB = await Match.findById(matchB._id).lean();
    assert.equal(voidedB.status, 'voided');
    assert.equal(voidedB.resultReason, 'server-restart');
    assert.equal(voidedB.players[0].ratingAfter, 1250);
    assert.equal(voidedB.players[1].ratingAfter, 1250);
    assert.ok(emittedEvents.some((e) => e.evt === 'match:end' && e.room === `match:${matchB._id}`));

    // Also test corrupted partial live state in Redis (1 player instead of 2)
    const matchPartial = await Match.create({
      players: [
        { user: users[0]._id, username: users[0].username, ratingBefore: 1250, ratingAfter: 1250 },
        { user: users[1]._id, username: users[1].username, ratingBefore: 1250, ratingAfter: 1250 },
      ],
      problems: probs.map((p) => p._id),
      timeControl: 'blitz',
      isRated: true,
      status: 'active',
      startedAt: new Date(Date.now() - 10000),
      endsAt: new Date(Date.now() + 290000),
    });
    matches.push(matchPartial._id);
    const partialConn = new Redis(redisUrl);
    await partialConn.set(
      `gridlok:match:live:${matchPartial._id}`,
      JSON.stringify({ matchId: String(matchPartial._id), status: 'active', players: [{ score: 99 }] })
    );
    await partialConn.quit();

    await recoverActiveMatchesOnBoot();
    const voidedPartial = await Match.findById(matchPartial._id).lean();
    assert.equal(voidedPartial.status, 'voided');
    assert.equal(voidedPartial.players[0].ratingAfter, 1250);

    // ---- Scenario (c): Kill API Mid-Match (SIGKILL) & Restart API Process ----
    const matchC = await Match.create({
      players: [
        { user: users[0]._id, username: users[0].username, ratingBefore: 1250, ratingAfter: 1250 },
        { user: users[1]._id, username: users[1].username, ratingBefore: 1250, ratingAfter: 1250 },
      ],
      problems: probs.map((p) => p._id),
      timeControl: 'blitz',
      isRated: true,
      status: 'active',
      startedAt: new Date(Date.now() - 10000),
      endsAt: new Date(Date.now() + 290000),
    });
    matches.push(matchC._id);
    await initLiveMatchState(matchC);
    await mutateLiveMatchState(matchC._id, (live) => {
      live.players[1].score = 1;
    });

    let apiLogs = '';
    const spawnApi = () => {
      const p = spawn('node', ['index.js'], {
        cwd: process.cwd(),
        env: { ...process.env, PORT: '5190', REDIS_URL: redisUrl, INSTANCE_COUNT: '1', MONGO_URI, JWT_SECRET },
        stdio: 'pipe',
      });
      p.stdout.on('data', (d) => { apiLogs += d.toString(); });
      p.stderr.on('data', (d) => { apiLogs += d.toString(); });
      return p;
    };

    apiProc = spawnApi();
    await waitForHttpOk('http://127.0.0.1:5190/health').catch((e) => {
      throw new Error(`${e.message}\nAPI Logs:\n${apiLogs}`);
    });

    // Kill API mid-match ungracefully with SIGKILL
    await stopChild(apiProc, 'SIGKILL');

    // Boot fresh replacement API against same Redis AOF + Mongo
    apiLogs = '';
    apiProc = spawnApi();
    await waitForHttpOk('http://127.0.0.1:5190/health').catch((e) => {
      throw new Error(`${e.message}\nAPI Logs (2):\n${apiLogs}`);
    });

    // Confirm Match C stayed active & intact with live score in Redis
    const checkC = await Match.findById(matchC._id).lean();
    const liveC = await getLiveMatchState(matchC._id);
    assert.equal(checkC.status, 'active', `Expected matchC active, got ${checkC.status}. Logs:\n${apiLogs}`);
    assert.equal(liveC.players[1].score, 1);
  } finally {
    await stopChild(apiProc, 'SIGTERM');
    if (matches.length > 0) await Match.deleteMany({ _id: { $in: matches } }).catch(() => {});
    if (users.length > 0) await User.deleteMany({ _id: { $in: users.map((u) => u._id) } }).catch(() => {});
    await closeRedis().catch(() => {});
    await stopChild(redisProc, 'SIGTERM');
    await mongoose.disconnect().catch(() => {});
    fs.rmSync(aofDir, { recursive: true, force: true });
    delete process.env.REDIS_URL;
  }
});
