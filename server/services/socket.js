import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import Challenge from '../models/Challenge.js';
import Match from '../models/Match.js';
import User from '../models/User.js';
import { judgeOrchestrator } from './judgeQueue.js';
import { logger } from './logger.js';
import { getRedisClient, getRedisPubSub, isRedisReady } from './redis.js';
import { getSystemSettings, setSystemIo } from './systemState.js';
import {
  TIME_CONTROLS,
  findMatchPair,
  joinQueue,
  leaveQueue,
} from './matchmaking.js';
import {
  buildViewerMatchState,
  createMatch,
  getActiveMatchForUser,
  handleMatchRun,
  handleMatchSubmit,
  handleUserDisconnect,
  handleUserReconnect,
  initMatchManager,
  recordAntiCheatEvent,
} from './matchManager.js';

const userSockets = new Map();
const queueJoinLog = new Map();
let sweepIntervalId = null;

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

async function checkQueueJoinLimit(userId) {
  if (isRedisReady()) {
    try {
      const redis = getRedisClient();
      const cdKey = `gridlok:rl:qcd:${userId}`;
      const minKey = `gridlok:rl:qmin:${userId}`;
      const cdOk = await redis.set(cdKey, '1', 'PX', 2000, 'NX');
      if (!cdOk) {
        return 'Please wait 2s before rejoining the queue';
      }
      const hits = await redis.incr(minKey);
      if (hits === 1) await redis.pexpire(minKey, 60000);
      if (hits > 5) {
        return 'Queue join rate limit exceeded (max 5 per minute)';
      }
      return null;
    } catch {
      // Fallback to local map
    }
  }

  const now = Date.now();
  const prev = (queueJoinLog.get(userId) || []).filter((t) => now - t < 60000);
  if (prev.length >= 5) {
    return 'Queue join rate limit exceeded (max 5 per minute)';
  }
  if (prev.length > 0 && now - prev[prev.length - 1] < 2000) {
    return 'Please wait 2s before rejoining the queue';
  }
  prev.push(now);
  queueJoinLog.set(userId, prev);
  return null;
}

function addSocketForUser(userId, socketId) {
  const uid = String(userId);
  if (!userSockets.has(uid)) userSockets.set(uid, new Set());
  userSockets.get(uid).add(socketId);
}

function removeSocketForUser(userId, socketId) {
  const uid = String(userId);
  const set = userSockets.get(uid);
  if (!set) return 0;
  set.delete(socketId);
  if (set.size === 0) {
    userSockets.delete(uid);
    return 0;
  }
  return set.size;
}

export async function disconnectUserSockets(userId) {
  const set = userSockets.get(String(userId));
  if (!set) return;
  for (const sid of set) {
    // Sockets will be disconnected by io instance if needed
    void sid;
  }
}

async function trySweepQueues() {
  for (const tc of Object.keys(TIME_CONTROLS)) {
    let pair = await findMatchPair(tc);
    while (pair) {
      const [a, b] = pair;
      try {
        await createMatch({
          timeControl: tc,
          isRated: true,
          playersInfo: [
            { userId: a.userId, username: a.username, isBot: false },
            { userId: b.userId, username: b.username, isBot: false },
          ],
        });
      } catch (err) {
        logger.error({ err: err.message }, 'Failed creating matched game');
      }
      pair = await findMatchPair(tc);
    }
  }
}

export function initSocket(httpServer, allowedOrigins) {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
    maxHttpBufferSize: 131072, // 128KB payload limit
  });

  const pubSub = getRedisPubSub();
  if (pubSub) {
    io.adapter(createAdapter(pubSub.pubClient, pubSub.subClient));
    logger.info('Socket.io Redis adapter attached');
  }

  initMatchManager(io);
  setSystemIo(io);

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token =
        cookies.gridlok_access ||
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user || user.deletedAt) {
        return next(new Error('Invalid authentication token'));
      }
      if (decoded.tv !== undefined && decoded.tv !== (user.tokenVersion ?? 0)) {
        return next(new Error('Session invalidated — please log in again'));
      }
      if (user.isBanned) {
        return next(new Error('Account is banned'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  if (sweepIntervalId) clearInterval(sweepIntervalId);
  sweepIntervalId = setInterval(() => {
    trySweepQueues().catch((err) => logger.error({ err: err.message }, 'Queue sweep error'));
  }, 2000);

  io.on('connection', (socket) => {
    const userId = String(socket.user._id);

    // Enforce single active socket per user locally immediately
    const existingSocketIds = userSockets.get(userId);
    if (existingSocketIds && existingSocketIds.size > 0) {
      for (const oldSid of [...existingSocketIds]) {
        if (oldSid === socket.id) continue;
        const oldSock = io.sockets.sockets.get(oldSid);
        if (oldSock) {
          oldSock.data.replaced = true;
          oldSock.emit('session:replaced', {
            message: 'Connected from another tab or window. This session was replaced.',
          });
          oldSock.disconnect(true);
        }
        existingSocketIds.delete(oldSid);
      }
    }

    addSocketForUser(userId, socket.id);
    socket.join(`user:${userId}`);

    // Disconnect stale tabs on other instances asynchronously AFTER attaching listeners
    if (isRedisReady()) {
      (async () => {
        try {
          const redis = getRedisClient();
          const remoteSockets = await io.in(`user:${userId}`).fetchSockets();
          for (const rs of remoteSockets) {
            if (rs.id === socket.id) continue;
            await redis.set(`gridlok:replaced_socket:${rs.id}`, '1', 'EX', 15);
            rs.emit('session:replaced', {
              message: 'Connected from another tab or window. This session was replaced.',
            });
            rs.disconnect(true);
          }
        } catch {
          // Non-blocking
        }
      })();
    }

    // Per-socket sliding-window event rate limiter (30 events / 5s)
    const eventTimestamps = [];
    socket.use(([event], next) => {
      if (event === 'ping' || event === 'pong') return next();
      const now = Date.now();
      while (eventTimestamps.length > 0 && now - eventTimestamps[0] > 5000) {
        eventTimestamps.shift();
      }
      if (eventTimestamps.length >= 30) {
        socket.emit('match:error', {
          message: 'Socket rate limit exceeded — please slow down.',
        });
        return next(new Error('Rate limit exceeded'));
      }
      eventTimestamps.push(now);
      return next();
    });

    handleUserReconnect(userId, socket).catch((err) => {
      logger.warn({ err: err.message, userId }, 'Reconnect check error');
    });

    socket.on('queue:join', async ({ timeControl } = {}) => {
      try {
        const sys = await getSystemSettings();
        if (sys?.maintenanceMode) {
          return socket.emit('queue:error', {
            message: sys.maintenanceMessage || 'Maintenance mode active. Matchmaking is paused.',
          });
        }
        if (judgeOrchestrator.isCircuitOpen()) {
          return socket.emit('queue:error', {
            message: 'Judge service is recovering from an outage. Ranked queues are paused temporarily.',
          });
        }

        const limitErr = await checkQueueJoinLimit(userId);
        if (limitErr) {
          return socket.emit('queue:error', { message: limitErr });
        }

        if (!TIME_CONTROLS[timeControl]) {
          return socket.emit('queue:error', { message: 'Invalid time control' });
        }

        const activeMatch = await getActiveMatchForUser(userId);
        if (activeMatch) {
          return socket.emit('queue:error', {
            message: 'You already have an active match',
            matchId: String(activeMatch._id),
          });
        }

        const freshUser = await User.findById(userId).select('username ratings isBanned emailVerified');
        if (freshUser?.isBanned) {
          return socket.emit('queue:error', { message: 'Account is banned' });
        }
        if (
          process.env.REQUIRE_EMAIL_VERIFICATION !== 'false' &&
          !freshUser?.emailVerified
        ) {
          return socket.emit('queue:error', {
            message: 'Please verify your email address before joining ranked matchmaking.',
            code: 'EMAIL_NOT_VERIFIED',
          });
        }

        const rating = freshUser.ratings?.[timeControl] ?? 1200;
        const entry = await joinQueue({
          userId,
          username: freshUser.username,
          rating,
          timeControl,
        });

        socket.emit('queue:joined', {
          timeControl,
          joinedAt: entry.joinedAt,
        });

        await trySweepQueues();
      } catch (err) {
        socket.emit('queue:error', { message: err.message });
      }
    });

    socket.on('queue:leave', async () => {
      await leaveQueue(userId);
      socket.emit('queue:left');
    });

    socket.on('match:play_bot', async ({ timeControl } = {}) => {
      try {
        if (process.env.ALLOW_BOT_MATCHES === 'false') {
          return socket.emit('queue:error', {
            message: 'Bot matches are currently disabled',
          });
        }
        if (!TIME_CONTROLS[timeControl]) {
          return socket.emit('queue:error', { message: 'Invalid time control' });
        }

        const activeMatch = await getActiveMatchForUser(userId);
        if (activeMatch) {
          return socket.emit('queue:error', {
            message: 'You already have an active match',
            matchId: String(activeMatch._id),
          });
        }

        await leaveQueue(userId);
        await createMatch({
          timeControl,
          isRated: false,
          playersInfo: [
            { userId, username: socket.user.username, isBot: false },
            { userId: null, username: 'GridBot-v1', isBot: true },
          ],
        });
      } catch (err) {
        socket.emit('queue:error', { message: err.message });
      }
    });

    socket.on('match:sync', async ({ matchId } = {}) => {
      try {
        const match = matchId
          ? await Match.findById(matchId)
          : await getActiveMatchForUser(userId);

        if (!match) {
          return socket.emit('match:error', { message: 'Match not found' });
        }

        const isParticipant = match.players.some(
          (p) => p.user && String(p.user) === userId
        );
        if (!isParticipant) {
          return socket.emit('match:error', { message: 'Not authorized for this match' });
        }

        await handleUserReconnect(userId, socket);
        socket.join(`match:${match._id}`);

        const state = await buildViewerMatchState(match, userId);
        socket.emit('match:state', state);
      } catch (err) {
        socket.emit('match:error', { message: err.message });
      }
    });

    socket.on('match:run', async (payload = {}) => {
      try {
        await handleMatchRun({ socket, ...payload });
      } catch (err) {
        socket.emit('match:error', { message: err.message || 'Run failed' });
      }
    });

    socket.on('match:submit', async (payload = {}) => {
      try {
        await handleMatchSubmit({ socket, ...payload });
      } catch (err) {
        socket.emit('match:error', { message: err.message || 'Submit failed' });
      }
    });

    socket.on('match:anticheat_event', async (payload = {}) => {
      try {
        await recordAntiCheatEvent({
          matchId: payload.matchId,
          userId,
          username: socket.user.username,
          type: payload.type,
          durationMs: payload.durationMs,
          length: payload.length,
        });
      } catch {
        // Non-blocking telemetry
      }
    });

    socket.on('challenge:join_room', async ({ code } = {}) => {
      try {
        if (!code) return;
        const challenge = await Challenge.findOne({ code: String(code).trim() })
          .populate('creator', 'username ratings')
          .populate('opponent', 'username ratings');

        if (!challenge || challenge.status === 'cancelled') {
          return socket.emit('challenge:error', { message: 'Challenge not found or expired' });
        }

        if (
          String(challenge.creator._id) !== userId &&
          !challenge.opponent &&
          challenge.status === 'waiting'
        ) {
          challenge.opponent = socket.user._id;
          await challenge.save();
          await challenge.populate('opponent', 'username ratings');
        }

        socket.join(`challenge:${challenge.code}`);
        io.to(`challenge:${challenge.code}`).emit('challenge:update', challenge);
      } catch (err) {
        socket.emit('challenge:error', { message: err.message });
      }
    });

    socket.on('challenge:toggle_rated', async ({ code, wantRated } = {}) => {
      try {
        const challenge = await Challenge.findOne({ code: String(code || '').trim() });
        if (!challenge || challenge.status !== 'waiting') return;

        if (String(challenge.creator) === userId) {
          challenge.ratedVotes.creator = Boolean(wantRated);
        } else if (challenge.opponent && String(challenge.opponent) === userId) {
          challenge.ratedVotes.opponent = Boolean(wantRated);
        } else {
          return;
        }

        challenge.isRated = Boolean(
          challenge.ratedVotes.creator && challenge.ratedVotes.opponent
        );
        await challenge.save();
        await challenge.populate('creator', 'username ratings');
        await challenge.populate('opponent', 'username ratings');

        io.to(`challenge:${challenge.code}`).emit('challenge:update', challenge);
      } catch (err) {
        socket.emit('challenge:error', { message: err.message });
      }
    });

    socket.on('challenge:accept', async ({ code } = {}) => {
      try {
        const sys = await getSystemSettings();
        if (sys?.maintenanceMode) {
          return socket.emit('challenge:error', {
            message: 'Maintenance mode active. New matches are paused.',
          });
        }
        if (judgeOrchestrator.isCircuitOpen()) {
          return socket.emit('challenge:error', {
            message: 'Judge service is temporarily recovering. Please retry shortly.',
          });
        }
        const challenge = await Challenge.findOne({ code: String(code || '').trim() })
          .populate('creator', 'username ratings emailVerified')
          .populate('opponent', 'username ratings emailVerified');

        if (!challenge || challenge.status !== 'waiting') {
          return socket.emit('challenge:error', { message: 'Challenge is no longer available' });
        }
        if (!challenge.opponent) {
          return socket.emit('challenge:error', { message: 'Waiting for an opponent to join' });
        }
        if (
          String(challenge.creator._id) !== userId &&
          String(challenge.opponent._id) !== userId
        ) {
          return socket.emit('challenge:error', { message: 'Not a participant' });
        }

        const [actA, actB] = await Promise.all([
          getActiveMatchForUser(challenge.creator._id),
          getActiveMatchForUser(challenge.opponent._id),
        ]);
        if (actA || actB) {
          return socket.emit('challenge:error', {
            message: 'One of the players already has an active match',
          });
        }

        const match = await createMatch({
          timeControl: challenge.timeControl,
          isRated: Boolean(challenge.isRated),
          playersInfo: [
            {
              userId: String(challenge.creator._id),
              username: challenge.creator.username,
              isBot: false,
            },
            {
              userId: String(challenge.opponent._id),
              username: challenge.opponent.username,
              isBot: false,
            },
          ],
        });

        challenge.status = 'matched';
        challenge.matchId = match._id;
        await challenge.save();
      } catch (err) {
        socket.emit('challenge:error', { message: err.message });
      }
    });

    socket.on('disconnect', async () => {
      const remaining = removeSocketForUser(userId, socket.id);
      if (socket.data?.replaced) return;
      if (isRedisReady()) {
        const wasReplaced = await getRedisClient().get(`gridlok:replaced_socket:${socket.id}`).catch(() => null);
        if (wasReplaced) return;
      }
      if (remaining === 0) {
        if (isRedisReady()) {
          const activeSockets = await io.in(`user:${userId}`).fetchSockets().catch(() => []);
          if (activeSockets.length > 0) return;
        }
        await leaveQueue(userId);
        await handleUserDisconnect(userId);
      }
    });
  });

  return io;
}

export function stopSocketSweep() {
  if (sweepIntervalId) {
    clearInterval(sweepIntervalId);
    sweepIntervalId = null;
  }
}
