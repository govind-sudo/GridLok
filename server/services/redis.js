import Redis from 'ioredis';
import { logger } from './logger.js';

let dataClient = null;
let pubClient = null;
let subClient = null;
let redisReady = false;

export async function initRedis() {
  const url = (process.env.REDIS_URL || '').trim();
  if (!url) {
    logger.info('REDIS_URL not set; using in-memory matchmaking and match state');
    return { enabled: false };
  }

  try {
    const opts = {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      enableReadyCheck: true,
    };

    dataClient = new Redis(url, opts);
    pubClient = new Redis(url, opts);
    subClient = new Redis(url, opts);

    for (const [name, client] of [
      ['data', dataClient],
      ['pub', pubClient],
      ['sub', subClient],
    ]) {
      client.on('error', (err) => {
        logger.warn({ err: err.message, client: name }, 'Redis client error');
      });
    }

    await Promise.all([
      dataClient.connect(),
      pubClient.connect(),
      subClient.connect(),
    ]);

    redisReady = true;
    logger.info('Redis connected for matchmaking, match state, and Socket.io adapter');
    return { enabled: true };
  } catch (err) {
    logger.warn(
      { err: err.message },
      'Redis connection failed; falling back to in-memory stores'
    );
    await closeRedis();
    return { enabled: false };
  }
}

export function isRedisReady() {
  return Boolean(redisReady && dataClient && dataClient.status === 'ready');
}

export function getRedisClient() {
  return isRedisReady() ? dataClient : null;
}

export function getRedisPubSub() {
  if (!isRedisReady() || !pubClient || !subClient) return null;
  return { pubClient, subClient };
}

export async function closeRedis() {
  redisReady = false;
  const clients = [dataClient, pubClient, subClient].filter(Boolean);
  dataClient = null;
  pubClient = null;
  subClient = null;
  await Promise.allSettled(clients.map((c) => c.quit()));
}
