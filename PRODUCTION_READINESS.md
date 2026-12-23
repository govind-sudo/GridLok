# GridLok Production-Readiness Report

**Target Profiles:**
- **Zero-Cost Single x86_64 VM:** 4 vCPU / 8 GB RAM, Ubuntu 22.04 LTS, Caddy same-origin HTTPS, local Redis (`noeviction`), internal Judge0 (`3` workers), external MongoDB Atlas M0 (`512 MB` free tier), Backblaze B2 / R2 `rclone` backups, Brevo/Resend free tier ([DEPLOY_FREE.md](file:///home/govind/GRIDLOK/docs/DEPLOY_FREE.md)).
- **Horizontal Multi-Instance:** ~1,000 registered users (~200 concurrent players, ~150 judge jobs/min peak) backed by Redis adapter & distributed locks ([docker-compose.prod.yml](file:///home/govind/GRIDLOK/docker-compose.prod.yml)).

**Assessment Date:** December 21, 2026

---

## 1. Deployment Architecture, Same-Origin & Single-vs-Multi Instance

| Item | Status | Notes & Verified Evidence |
| :--- | :--- | :--- |
| Same-origin Caddy + SPA + WebSocket proxy | **Done** | [Caddyfile](file:///home/govind/GRIDLOK/Caddyfile) & [client/Dockerfile](file:///home/govind/GRIDLOK/client/Dockerfile) serve Vite build from `/srv/client` with `try_files` SPA fallback and reverse-proxy `/api/*`, `/socket.io/*`, `/health`, `/ready`, `/metrics` via single `DOMAIN` env var. |
| Cookie, CORS, CSRF same-origin + subdomain toggle | **Done** | `getCookiePolicyOptions()` in [security.js](file:///home/govind/GRIDLOK/server/middleware/security.js) & [auth.js](file:///home/govind/GRIDLOK/server/routes/auth.js) default to `SameSite=lax` same-origin; setting `CROSS_SUBDOMAIN_AUTH=true` + `COOKIE_DOMAIN=.yourdomain.com` enables `SameSite=none; Secure` across subdomains. CORS builds automatically from `CLIENT_URL` or `https://$DOMAIN` ([index.js](file:///home/govind/GRIDLOK/server/index.js)). |
| Single x86 VM Compose & 8 GB RAM budget | **Done** | [docker-compose.single-vm.yml](file:///home/govind/GRIDLOK/docker-compose.single-vm.yml): `caddy` (192M), `api` (`INSTANCE_COUNT=1`, `--max-old-space-size=1024`, `UV_THREADPOOL_SIZE=16`, `JUDGE_QUEUE_CONCURRENCY=3`, 1280M), `redis` (`--maxmemory 256mb --maxmemory-policy noeviction`, 320M), `judge0-server` (1024M, internal network only), `judge0-workers` (`COUNT=3`, 2048M), `judge0-db` (512M), `judge0-redis` (`noeviction`, 192M) — ~5.57 GB combined container limits leaving OS + 4 GB swap headroom. |
| Multi-instance Redis state + startup lock | **Done** | Redis-backed when `REDIS_URL` is set: matchmaking queues + distributed sweep lock ([matchmaking.js](file:///home/govind/GRIDLOK/server/services/matchmaking.js)), pre-match metadata + disconnect forfeit lease + match action rate limit ([matchManager.js](file:///home/govind/GRIDLOK/server/services/matchManager.js)), HTTP user/IP rate limiters ([rateLimit.js](file:///home/govind/GRIDLOK/server/middleware/rateLimit.js)), queue-join rate limits + cross-instance `session:replaced` ([socket.js](file:///home/govind/GRIDLOK/server/services/socket.js)), and per-user Judge lock ([judgeQueue.js](file:///home/govind/GRIDLOK/server/services/judgeQueue.js)). Without Redis, [instanceGuard.js](file:///home/govind/GRIDLOK/server/services/instanceGuard.js) refuses `INSTANCE_COUNT > 1` or any duplicate live process via Mongo singleton lease. |
| Two-instance + single Redis live test | **Done** | Verified in [multiInstanceRedis.test.js](file:///home/govind/GRIDLOK/server/tests/multiInstanceRedis.test.js): refuses `INSTANCE_COUNT=2` without Redis, then boots `node index.js` on ports `5101` & `5102` against one local `redis-server`, matches users queued on separate instances, and starts the duel cleanly (`2/2` pass, ~6.3s total). Caught & fixed BullMQ's `maxRetriesPerRequest: null` requirement + async listener registration race in `socket.js`. |

---

## 2. Database & Atlas M0 Free-Tier Optimization (512 MB Cap)

| Item | Status | Notes & Verified Evidence |
| :--- | :--- | :--- |
| Atlas M0 pool cap & index trimming | **Done** | [db.js](file:///home/govind/GRIDLOK/server/services/db.js) limits pool (`MONGO_MAX_POOL_SIZE=8`, `minPoolSize=1`). Redundant standalone `Problem` `rating` index trimmed ([Problem.js](file:///home/govind/GRIDLOK/server/models/Problem.js)). |
| Query `explain()` verification | **Done** | `node server/scripts/verifyIndexes.js` confirmed all 4 hot queries execute as `IXSCAN` + `LIMIT` (`0–1 ms`): `ratings.rapid_-1_wins_-1`, `difficulty_1_rating_1`, `players.user_1_createdAt_-1`, `dateKey_1_status_1_solveTimeMs_1_wrongSubmissions_1_solvedAt_1`. |
| TTL cleanup & heavy-blob pruning | **Done** | TTL indexes active on [AuthToken.js](file:///home/govind/GRIDLOK/server/models/AuthToken.js) (`expiresAt`), [Challenge.js](file:///home/govind/GRIDLOK/server/models/Challenge.js) (`30m`), [Report.js](file:///home/govind/GRIDLOK/server/models/Report.js) (resolved/dismissed `90d`), and [Submission.js](file:///home/govind/GRIDLOK/server/models/Submission.js) (`180d`). Daily cron prunes bulky `submissions`/`antiCheatEvents` on matches >90 days (`pruneOldMatchBlobs()` in [dailyCron.js](file:///home/govind/GRIDLOK/server/services/dailyCron.js)). |
| Atlas 512 MB storage meter & 80% alert | **Done** | `getAtlasStorageUsage()` exposed in `/metrics` ([metrics.js](file:///home/govind/GRIDLOK/server/routes/metrics.js)) and [AdminOpsTab.jsx](file:///home/govind/GRIDLOK/client/src/components/admin/AdminOpsTab.jsx), triggering `ALERT_WEBHOOK_URL` at `>= 80%` (`409.6 MB`). Live DB measurement: **`14.19 MB / 512 MB` (`2.8%`)** (`12.17 MB` data, `2.02 MB` indexes). |
| Nightly `mongodump` + `rclone` (B2/R2) backups | **Done** | [backup-rclone.sh](file:///home/govind/GRIDLOK/scripts/backup-rclone.sh) (7-day remote retention via `rclone delete --min-age 7d`) and [test-restore-rclone.sh](file:///home/govind/GRIDLOK/scripts/test-restore-rclone.sh). Local archive + restore round-trip verified cleanly. |

---

## 3. Dependency Upgrade & Security Audit

| Item | Status | Notes & Advisory Analysis |
| :--- | :--- | :--- |
| Mongoose upgrade on branch `chore/upgrade-mongoose` | **Done** | Upgraded `mongoose` to **`9.13.6`** on branch `chore/upgrade-mongoose`. Server `npm audit --omit=dev`: **0 vulnerabilities** (`found 0 vulnerabilities`). Client `npm audit --omit=dev`: **0 vulnerabilities**. All **37/37** server unit/security/multi-instance tests and `verifyIndexes.js` pass with zero breaking changes on Mongoose `9.13.6`. |
| Advisory impact assessment (pre-upgrade) | **Done** | The 3 CVEs under pre-upgrade `mongodb` driver were: **(1) SRV validation redirect (`GHSA-qmhq-mh7j-xr7c`)** — real risk on Atlas `mongodb+srv://` strings in production if DNS were spoofed; **(2) Timeout reply cross-talk (`GHSA-77w5-j825-v4qm`)** — real risk under concurrent multi-user Atlas M0 queries when `socketTimeoutMS` fires; **(3) OIDC environment confusion (`GHSA-c5cf-gf4q-92vj`)** — low risk (GridLok uses SCRAM credentials, not Mongo OIDC), resolved nonetheless by upgrading to `9.13.6`. |
| CI audit policy (warn high / fail critical) | **Done** | Updated [.github/workflows/ci-cd.yml](file:///home/govind/GRIDLOK/.github/workflows/ci-cd.yml) to warn on `--audit-level=high` and fail builds on `--audit-level=critical` (`--omit=dev`). |

---

## 4. Email Verification, Deliverability & Admin Controls

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Unverified user banner & clear ranked-lock notice | **Done** | Top banner in [App.jsx](file:///home/govind/GRIDLOK/client/src/App.jsx) + security card in [Settings.jsx](file:///home/govind/GRIDLOK/client/src/pages/Settings.jsx) clearly explain why Ranked Matchmaking & Daily Leaderboards require verification (anti-smurfing/fair play), keep Practice open, and offer 1-click Resend Verification. |
| Admin **Send Test Email** & **Manually Verify User** | **Done** | Added `POST /api/admin/system/test-email` and `POST /api/admin/users/verify` (audit-logged with `adminAudit: true`) in [admin.js](file:///home/govind/GRIDLOK/server/routes/admin.js) and UI controls in [AdminOpsTab.jsx](file:///home/govind/GRIDLOK/client/src/components/admin/AdminOpsTab.jsx). |
| SPF / DKIM / DMARC Checklist & Brevo/Resend DNS | **Done** | Complete DNS table & pre-launch verification checklist in [EMAIL_DELIVERABILITY.md](file:///home/govind/GRIDLOK/docs/EMAIL_DELIVERABILITY.md). |

---

## 5. Session/Cookie Playwright E2E & Zero-Cost Docs

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Playwright E2E script (`stagingAuthSocket.mjs`) | **Done (Not Run Locally — No Playwright Binary)** | Created [stagingAuthSocket.mjs](file:///home/govind/GRIDLOK/tests/e2e/stagingAuthSocket.mjs) verifying `signup -> verify -> login -> hard refresh -> logout -> re-login -> WebSocket connect -> Bot Match` and asserting `gridlok_access`, `gridlok_refresh`, and `gridlok_csrf` cookies across separate frontend/API subdomains or Caddy same-origin. Run on CI/staging once `playwright` + Chromium are installed (`npm i -D playwright`). |
| Zero-cost deployment docs | **Done** | Created [DEPLOY_FREE.md](file:///home/govind/GRIDLOK/docs/DEPLOY_FREE.md) covering Student Pack 4vCPU/8GB x86 VM, UFW `22/80/443`, 4 GB swap, Ubuntu 22.04 `systemd.unified_cgroup_hierarchy=0` fix for Judge0 `isolate`, Caddy HTTPS, seed/admin setup, Home Server + Cloudflare Tunnel (`COOKIE_SECURE=true`), and Oracle ARM64 x86/seccomp compatibility warning. |

---

## 6. Realistic Load Test Measurements (`server/tests/loadTest.js`)

Executed against local Node 22 API (`http://127.0.0.1:5000`) connected to remote MongoDB Atlas M0 (`MONGO_MAX_POOL_SIZE=8`, bcrypt cost 12, local `.env` `JUDGE0_API_URL=https://ce.judge0.com`):

### Benchmark A — Unauthenticated Public & Daily Stampede Protection (Cached)
- **300 VUs public API (`/api/leaderboard`, `/api/system/status`, `/api/system/ranks`, `/health`, 1,500 reqs):** `100% 200 OK`, **`p50 = 217.50 ms`**, **`p95 = 643.78 ms`**, `max = 1,367.95 ms`.
- **200-VU Midnight Daily Burst (`/api/daily/today`, `/api/daily/leaderboard`, 600 reqs):** `100% 200 OK`, **`p50 = 120.69 ms`**, **`p95 = 256.58 ms`**, `max = 265.46 ms` (improved 41x from 5,035 ms p50 after adding stampede-coalescing cache).

### Benchmark B — Authenticated Cookies + CSRF + 120 Sockets + Real Judge Path (`200` VUs)
- **200 Authenticated Logins (real httpOnly + CSRF cookies, 40 concurrency):** `200/200 200 OK`, **`p50 = 12,226 ms`**, **`p95 = 19,927 ms`**. *Finding:* Node default `UV_THREADPOOL_SIZE=4` serialized 40 parallel `bcrypt` cost-12 hashes + WAN Atlas latency. Added `UV_THREADPOOL_SIZE=16` to production Compose configs.
- **200-VU Authenticated Daily Start + Today + Leaderboard Burst (400 reqs):** `400/400 200 OK`, **`p50 = 4,753 ms`**, **`p95 = 11,646 ms`** (reflects ~200–300 ms dev WAN RTT to Atlas M0 across uncached `POST /daily/start` + `requireAuth` DB lookups queued across `pool=8`). On co-located VM <-> Atlas same-region (~2 ms RTT), this drops proportionally.
- **120 Authenticated Sockets (60 matches × 2 players):** `120/120` connected cleanly, **`p50 = 868.23 ms`**, **`p95 = 982.81 ms`**.
- **Real Judge Path & Circuit Breaker Check:** Community endpoint (`ce.judge0.com`) rejected unkeyed concurrent burst upstream (`503` at wave 2 -> tripped `circuitState: "OPEN"` after 8 errors, protecting the platform; same-user parallel runs returned `[503, 429]` verifying concurrency-1 + 2s rate limits). Full **60-match bot Judge0 saturation point** requires running `loadTest.js` against the local/staging `docker-compose.single-vm.yml` Judge0 workers.
- **API Process Resource Usage:** Pre-load `147.8 MB` RSS (`1.5%` CPU) → Post-load `148.8 MB` RSS (`1.2%` CPU) — negligible `+1.0 MB` retention.

---

## 7. Mongo Write Budget & Login CPU Optimization (Atlas M0 Free Tier)

### Measured Per-Flow Mongo Operations (`node server/scripts/auditWriteBudget.js`)
Instrumented directly via MongoDB driver `monitorCommands: true` (`AsyncLocalStorage` command tracker in [db.js](file:///home/govind/GRIDLOK/server/services/db.js)):

| Operation Flow | Total Ops | Reads | Writes | Command Breakdown |
| :--- | :---: | :---: | :---: | :--- |
| **Login** | **2** | 1 | 1 | `users.find` (1), `users.update` (1 — failed count reset, streak sync, refresh hash) |
| **Practice Submit** | **5** | 2 | 3 | `submissions.insert` (1), `problems.find` (1), `problems.update` (1), `userproblemstatuses.find` (1), `userproblemstatuses.insert` (1) |
| **Daily Submit (core)** | **4** | 0 | 4 | `dailyattempts.insert/update`, `dailychallenges.update` |
| **Match Start & Activate** | **8** | 6 | 2 | `submissions.distinct` (1), `matches.find` (2), `problems.find` (1), `users.find` (2), `matches.insert` (1), `matches.update` (1) |
| **During Live Match** *(5 anti-cheat events + bot solve + run/submits)* | **0** | **0** | **0** | **All live progress, scores, submissions & anti-cheat events stay in Redis ([matchStateStore.js](file:///home/govind/GRIDLOK/server/services/matchStateStore.js))!** |
| **Match End Flush** *(Elo + Progression + Batched Anti-Cheat)* | **13** | 5 | 8 | `matches.findAndModify` (2), `users.find` (4), `users.update` (6), `problems.find` (1) |

### Every Write That Happens During a Live Match
1. `createMatch()` inserts the initial `waiting` `Match` document (**1 write**).
2. `activateMatch()` updates `Match` to `active` with `startedAt` and `endsAt` (**1 write**).
3. Between `activateMatch()` and `finishMatch()` / `voidMatchDueToJudgeOutage()`: **0 Mongo `Match` or `User` writes occur** for tab switches, large pastes, `match:run`, wrong submits, human solves, or bot solves (non-blocking problem acceptance counters update only `Problem` / `UserProblemStatus`).
4. `finishMatch()` (or `void` / `forfeit`) flushes batched `antiCheatEvents`, `submissions`, final `players` scores/XP/ratings, and `status` cleanly in one end-of-match pass.

### Login CPU Cost (`BCRYPT_COST` + Bounded Hash Pool)
Measured on this 16-core x86 machine (`BCRYPT_MAX_CONCURRENCY = cores - 1 = 15` via [bcryptPool.js](file:///home/govind/GRIDLOK/server/services/bcryptPool.js)):

| `BCRYPT_COST` | Single Hash (ms) | Single Compare Avg (ms) | 20 Concurrent Compares (ms) | Notes |
| :---: | :---: | :---: | :---: | :--- |
| **10** | 69.28 ms | 58.73 ms | 1,150.39 ms | Fastest login burst throughput |
| **11 (Default)** | 117.23 ms | 118.78 ms | 2,298.56 ms | **2x faster than cost 12**, auto-rehashes cost-12 hashes on next login |
| **12** | 228.17 ms | 229.40 ms | 4,689.54 ms | Saturated `UV_THREADPOOL_SIZE=4` at `p95=19.9s` under 200-VU burst |

### Peak Mongo Ops/Sec Under 60 Simulated Concurrent Matches (`loadTest.js`) & Auth Cache Effect
- **Before `requireAuth` Caching:** `readsPerSec = 124/s`, `writesPerSec = 0/s`, `peakOpsPerSec = 155/s`, `totalReads = 2,391`, `totalWrites = 810` (`totalOps = 3,201`) across **60/60 simulated matches**, **200 cookie/CSRF logins**, **400 daily/leaderboard requests**, and **120 live anti-cheat events**.
- **After `requireAuth` + `optionalAuth` 20s Redis/Memory Caching ([auth.js](file:///home/govind/GRIDLOK/server/middleware/auth.js)):** Post-burst `readsPerSec` dropped from **`124/s -> 9/s`** (`-92.7%` steady reads/sec; `writesPerSec = 1/s`, `budget usage = 10%`), and `totalReads` decreased from `2,391 -> 2,253` (`totalOps = 3,063`; `peakOpsPerSec = 168/s` during simultaneous 60-match `selectProblemsForMatch` cold creation burst).
- **Immediate Auth Cache Invalidation Verified ([chaosRecovery.test.js](file:///home/govind/GRIDLOK/server/tests/chaosRecovery.test.js)):** `invalidateAuthUserCache(userId)` runs on password reset, password change, `logout` / `logout-all`, ban, role change, email verification, 2FA toggle, preferences, and account deletion — verified immediately blocking invalidated reset tokens (`401`) and banned accounts (`403`) with zero stale TTL window.

### Redis Durability & Automated Chaos Verification
- **AOF + Volume Persistence Across All Compose Files:** App Redis (`docker-compose.yml`, `docker-compose.single-vm.yml`, `docker-compose.prod.yml`, `docker-compose.staging.yml`) uses `--appendonly yes --appendfsync everysec` with `--maxmemory-policy noeviction` and named volumes (`redis_data` / `redis_staging_data`), isolated from Judge0's own Redis.
- **Boot Consistency Guard & Chaos Suite (`node --test tests/chaosRecovery.test.js`):**
  - **(a) Redis restart mid-match (AOF):** `recoverActiveMatchesOnBoot()` preserves live score and batched anti-cheat events from AOF and resumes active timer cleanly.
  - **(b) Redis wipe or partial/corrupted state mid-match:** `validateLiveMatchState()` rejects missing or partial state; recovery voids the match (`status: 'voided'`, `resultReason: 'server-restart'`, zero Elo change) and notifies both players via `match:end`. Partial data is never scored.
  - **(c) API process `SIGKILL` mid-match:** Replacement API container recovers active match timer & intact Redis AOF scores automatically on boot. Documented in [RUNBOOK.md](file:///home/govind/GRIDLOK/docs/RUNBOOK.md).

---

## 8. Remaining Manual Steps Before Public Traffic

1. **Staging Judge0 Load & Playwright Run:** Bring up `docker-compose.single-vm.yml` (with Ubuntu cgroup v1 reboot if on Ubuntu 22.04) and run `LOAD_VUS=200 node server/tests/loadTest.js` + `node tests/e2e/stagingAuthSocket.mjs` against real local Judge0 workers to observe the exact `JudgeBusy` saturation threshold on your VM, plus run a **2-hour soak** and **mobile Lighthouse audit**.
2. **Replace `TODO-LEGAL` & Configure Secrets:** Fill legal details in [LegalPages.jsx](file:///home/govind/GRIDLOK/client/src/pages/LegalPages.jsx), configure `server/.env.production`, add Brevo/Resend DNS records per [EMAIL_DELIVERABILITY.md](file:///home/govind/GRIDLOK/docs/EMAIL_DELIVERABILITY.md), and schedule [backup-rclone.sh](file:///home/govind/GRIDLOK/scripts/backup-rclone.sh) on cron.
3. **Client Production Build Stats (Verified):** `vite build` exited `0` (`index`: `413.94 kB` / `128.98 kB` gzip; dynamic Sentry + route splitting).
