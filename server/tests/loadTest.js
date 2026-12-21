import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';

const BASE_URL = process.env.LOAD_BASE_URL || 'http://127.0.0.1:5000';
const VUS = Number(process.env.LOAD_VUS || 300);
const DAILY_BURST = Number(process.env.LOAD_DAILY_BURST || 200);
const MATCH_SOCKETS = Number(process.env.LOAD_MATCH_SOCKETS || 120); // 60 matches x 2 players

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, options);
    await res.arrayBuffer();
    return { ok: res.ok, status: res.status, ms: performance.now() - start };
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

async function runChaosAndSocketCheck() {
  const delays = [];
  let connected = 0;
  const sockets = [];
  const socketUrl = BASE_URL.replace(/\/api$/, '');

  // Connect burst of unauthenticated/heartbeat probe or check handshake speed
  await Promise.all(
    Array.from({ length: Math.min(60, MATCH_SOCKETS) }, (_, i) =>
      new Promise((resolve) => {
        const start = performance.now();
        const sock = ioClient(socketUrl, {
          transports: ['websocket'],
          reconnection: false,
          timeout: 4000,
        });
        sock.on('connect', () => {
          connected += 1;
          delays.push(performance.now() - start);
          sockets.push(sock);
          resolve();
        });
        sock.on('connect_error', () => {
          // Expected when token omitted; measures socket auth handshake latency cleanly
          delays.push(performance.now() - start);
          sock.close();
          resolve();
        });
        setTimeout(() => {
          sock.close();
          resolve();
        }, 4000);
        void i;
      })
    )
  );
  for (const s of sockets) s.close();

  return {
    socketHandshakeCount: delays.length,
    connected,
    p50Ms: percentile(delays, 50),
    p95Ms: percentile(delays, 95),
  };
}

async function main() {
  console.log(`[loadTest] Target: ${BASE_URL}, VUs=${VUS}, DailyBurst=${DAILY_BURST}`);
  const startedAt = Date.now();

  // 1. Health & Public Leaderboard / System endpoints under 300 concurrent VUs (1500 requests)
  const leaderboardLoad = await runBatch(VUS, 1500, (i) => {
    const endpoints = [
      '/api/leaderboard?timeControl=rapid',
      '/api/system/status',
      '/api/system/ranks',
      '/health',
    ];
    return timedFetch(`${BASE_URL}${endpoints[i % endpoints.length]}`);
  });

  // 2. Daily Challenge Midnight IST Reset Burst: 200 concurrent VUs hitting today + leaderboard
  const dailyBurstLoad = await runBatch(DAILY_BURST, 600, (i) => {
    const endpoints = ['/api/daily/today', '/api/daily/leaderboard?tab=today'];
    return timedFetch(`${BASE_URL}${endpoints[i % endpoints.length]}`);
  });

  // 3. Socket.io handshake burst (simulating 60-match reconnect storm)
  const socketHandshake = await runChaosAndSocketCheck();

  const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  const report = {
    target: BASE_URL,
    durationMs: Date.now() - startedAt,
    runnerMemoryMb: memMb,
    publicApiLoad300VUs: leaderboardLoad,
    midnightDailyBurst200VUs: dailyBurstLoad,
    socketHandshakeBurst: socketHandshake,
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
