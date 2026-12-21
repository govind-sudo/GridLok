import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import Match from '../models/Match.js';
import User from '../models/User.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gridlok';
const JWT_SECRET = process.env.JWT_SECRET || 'test-multi-secret';
const REDIS_PORT = 6399;
const REDIS_URL = `redis://127.0.0.1:${REDIS_PORT}`;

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
  throw new Error(`Timed out waiting for TCP port ${port}`);
}

async function waitForHttpOk(url, timeoutMs = 15000, logBufferRef = null) {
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
  throw new Error(`Timed out waiting for ${url}. Logs:\n${logBufferRef?.text || '(none)'}`);
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) return resolve();
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 4000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

test('Single-instance guard refuses INSTANCE_COUNT=2 without REDIS_URL', async () => {
  const child = spawn('node', ['index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: '5199',
      REDIS_URL: '',
      INSTANCE_COUNT: '2',
      MONGO_URI,
      JWT_SECRET,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  child.stdout.on('data', (d) => { output += d.toString(); });
  child.stderr.on('data', (d) => { output += d.toString(); });

  const code = await new Promise((resolve) => child.once('exit', resolve));
  assert.notEqual(code, 0);
  assert.equal(output.includes('requires REDIS_URL'), true);
});

test('Multi-instance Redis: players queued on two separate server instances match and start duel cleanly', { timeout: 60000 }, async (t) => {
  const hasRedisBin = fs.existsSync('/usr/bin/redis-server');
  if (!hasRedisBin) {
    t.skip('redis-server binary not available');
    return;
  }

  const redisDir = '/tmp/gridlok-redis-test';
  fs.mkdirSync(redisDir, { recursive: true });
  const redisProc = spawn('/usr/bin/redis-server', [
    '--port', String(REDIS_PORT),
    '--dir', redisDir,
    '--save', '',
    '--appendonly', 'no',
  ], { stdio: 'ignore' });

  await waitForTcpPort(REDIS_PORT);
  await mongoose.connect(MONGO_URI);

  let userA;
  let userB;
  let inst1;
  let inst2;
  let sockA;
  let sockB;
  let createdMatchId = null;

  try {
    const suffix = Date.now().toString().slice(-6);
    [userA, userB] = await User.create([
      {
        username: `mi_alpha_${suffix}`,
        email: `mi_alpha_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        acceptedLegal: true,
        legalAcceptedAt: new Date(),
        ratings: { blitz: 1200, rapid: 1200, classic: 1200 },
      },
      {
        username: `mi_bravo_${suffix}`,
        email: `mi_bravo_${suffix}@gridlok.test`,
        password: 'Password123!',
        emailVerified: true,
        acceptedLegal: true,
        legalAcceptedAt: new Date(),
        ratings: { blitz: 1210, rapid: 1210, classic: 1210 },
      },
    ]);

    const tokenA = jwt.sign({ id: userA._id, role: 'user', tv: 0 }, JWT_SECRET, { expiresIn: '1h' });
    const tokenB = jwt.sign({ id: userB._id, role: 'user', tv: 0 }, JWT_SECRET, { expiresIn: '1h' });

    inst1 = spawn('node', ['index.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: '5101',
        INSTANCE_COUNT: '2',
        REDIS_URL,
        MONGO_URI,
        JWT_SECRET,
        CLIENT_URL: 'http://localhost:5173',
      },
      stdio: 'pipe',
    });

    inst2 = spawn('node', ['index.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: '5102',
        INSTANCE_COUNT: '2',
        REDIS_URL,
        MONGO_URI,
        JWT_SECRET,
        CLIENT_URL: 'http://localhost:5173',
      },
      stdio: 'pipe',
    });

    const logs1 = { text: '' };
    const logs2 = { text: '' };
    inst1.stdout.on('data', (d) => { logs1.text += d.toString(); });
    inst1.stderr.on('data', (d) => { logs1.text += d.toString(); });
    inst2.stdout.on('data', (d) => { logs2.text += d.toString(); });
    inst2.stderr.on('data', (d) => { logs2.text += d.toString(); });

    await Promise.all([
      waitForHttpOk('http://127.0.0.1:5101/health', 15000, logs1),
      waitForHttpOk('http://127.0.0.1:5102/health', 15000, logs2),
    ]);

    sockA = ioClient('http://127.0.0.1:5101', {
      auth: { token: tokenA },
      transports: ['websocket'],
      reconnection: false,
    });
    sockB = ioClient('http://127.0.0.1:5102', {
      auth: { token: tokenB },
      transports: ['websocket'],
      reconnection: false,
    });

    sockA.on('queue:error', (e) => console.error('[multiInstanceTest] sockA queue:error', e));
    sockB.on('queue:error', (e) => console.error('[multiInstanceTest] sockB queue:error', e));

    await Promise.all([
      new Promise((res, rej) => {
        sockA.once('connect', res);
        sockA.once('connect_error', rej);
      }),
      new Promise((res, rej) => {
        sockB.once('connect', res);
        sockB.once('connect_error', rej);
      }),
    ]);

    const foundAPromise = new Promise((res) => sockA.once('match:found', res));
    const foundBPromise = new Promise((res) => sockB.once('match:found', res));
    const startAPromise = new Promise((res) => sockA.once('match:start', res));
    const startBPromise = new Promise((res) => sockB.once('match:start', res));

    sockA.emit('queue:join', { timeControl: 'blitz' });
    await new Promise((r) => setTimeout(r, 300));
    sockB.emit('queue:join', { timeControl: 'blitz' });

    const [foundA, foundB] = await Promise.all([foundAPromise, foundBPromise]);
    assert.ok(foundA.matchId);
    assert.equal(foundA.matchId, foundB.matchId);
    createdMatchId = foundA.matchId;

    const [startA, startB] = await Promise.all([startAPromise, startBPromise]);
    assert.equal(startA.matchId, createdMatchId);
    assert.equal(startB.matchId, createdMatchId);
    assert.equal(startA.status, 'active');
    assert.ok(startA.currentProblem?.functionName);
    assert.equal(startA.currentProblem.functionName, startB.currentProblem.functionName);
  } catch (err) {
    console.error('[multiInstanceTest] ERROR:', err.message);
    console.error('INST1 LOGS:', logs1?.text);
    console.error('INST2 LOGS:', logs2?.text);
    throw err;
  } finally {
    sockA?.close();
    sockB?.close();
    await stopChild(inst1);
    await stopChild(inst2);
    await stopChild(redisProc);
    if (createdMatchId) {
      await Match.deleteOne({ _id: createdMatchId }).catch(() => {});
    }
    if (userA) await User.deleteOne({ _id: userA._id }).catch(() => {});
    if (userB) await User.deleteOne({ _id: userB._id }).catch(() => {});
    await mongoose.disconnect().catch(() => {});
    fs.rmSync(redisDir, { recursive: true, force: true });
  }
});
