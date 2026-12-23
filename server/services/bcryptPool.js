import os from 'node:os';
import bcrypt from 'bcryptjs';

export class AuthBusyError extends Error {
  constructor(message = 'Authentication queue busy, please retry in a moment') {
    super(message);
    this.name = 'AuthBusyError';
    this.statusCode = 503;
  }
}

export function getTargetBcryptCost() {
  return Math.min(14, Math.max(8, Number(process.env.BCRYPT_COST || 11)));
}

export function getBcryptCostFromHash(hash = '') {
  const m = String(hash).match(/^\$2[abxy]\$(\d{2})\$/);
  return m ? Number(m[1]) : null;
}

class BoundedBcryptPool {
  constructor() {
    this.active = 0;
    this.waiting = [];
  }

  get maxConcurrency() {
    const cores = os.cpus()?.length || 2;
    const envCap = Number(process.env.BCRYPT_MAX_CONCURRENCY || 0);
    return Math.max(1, envCap > 0 ? envCap : cores - 1);
  }

  get maxQueue() {
    return Math.max(10, Number(process.env.LOGIN_HASH_MAX_QUEUE || 80));
  }

  async run(taskFn) {
    if (this.active >= this.maxConcurrency) {
      if (this.waiting.length >= this.maxQueue) {
        throw new AuthBusyError();
      }
      await new Promise((resolve) => {
        this.waiting.push(resolve);
      });
    }

    this.active += 1;
    try {
      return await taskFn();
    } finally {
      this.active -= 1;
      const next = this.waiting.shift();
      if (next) next();
    }
  }

  getStats() {
    return {
      activeHashes: this.active,
      queuedHashes: this.waiting.length,
      maxConcurrency: this.maxConcurrency,
      maxQueue: this.maxQueue,
      targetCost: getTargetBcryptCost(),
    };
  }
}

export const bcryptPool = new BoundedBcryptPool();

export function boundedBcryptCompare(plain, hash) {
  return bcryptPool.run(() => bcrypt.compare(plain, hash));
}

export function boundedBcryptHash(plain, cost = getTargetBcryptCost()) {
  return bcryptPool.run(async () => {
    const salt = await bcrypt.genSalt(cost);
    return bcrypt.hash(plain, salt);
  });
}
