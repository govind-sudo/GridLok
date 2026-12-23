# GridLok Production Operations Runbook

## 1. Architecture Summary
- **Reverse Proxy / TLS / Static Client**: Caddy (`Caddyfile`) serving pre-built Vite static bundle + reverse-proxying `/api/*`, `/socket.io/*`, `/health`, `/ready`, `/metrics`.
- **API & Realtime Workers**: Node 22 (`server/index.js`) with `@socket.io/redis-adapter`, BullMQ judge queue, Redis caching, and automatic match recovery on boot.
- **Data Stores**: MongoDB 7 (primary persistent state) + Redis 7 (queue, cache, Socket.io pub/sub, BullMQ).
- **Code Execution Sandbox**: Self-hosted Judge0 (`judge0-server`, `judge0-workers`, Postgres, Redis) on an isolated Docker bridge network with `enable_network: false`.

---

## 2. Deployment & Rolling Restarts (Zero-Downtime)
### Production Deploy
1. Verify CI passes on `main` (unit tests, security tests, `npm audit`, Vite production build).
2. On the production host:
   ```bash
   cd /opt/gridlok
   git pull origin main
   docker compose -f docker-compose.prod.yml build server caddy
   docker compose -f docker-compose.prod.yml up -d --no-deps --scale server=3 server
   sleep 10
   docker compose -f docker-compose.prod.yml up -d --no-deps --scale server=2 server
   docker compose -f docker-compose.prod.yml up -d --no-deps caddy
   ```
3. Verify readiness: `curl -fsS https://your-domain/ready` returns `200 OK`.

### Rollback
1. Identify last healthy commit SHA: `git log -n 5 --oneline`.
2. Check out previous SHA and run the same rolling scale-up/down:
   ```bash
   git checkout <GOOD_SHA>
   docker compose -f docker-compose.prod.yml up -d --no-deps --build server caddy
   ```

### Graceful Restart
Sending `SIGTERM` triggers `shutdown('SIGTERM')` in `server/index.js`: stops matchmaking sweeps, stops daily cron, safely voids/saves active matches via `finishAllActiveMatchesOnShutdown()`, closes BullMQ & email queues, drains Socket.io, and disconnects Redis + Mongo.

---

## 3. Judge0 Recovery & Outage Response
1. **Automatic Protection**: After `JUDGE_CIRCUIT_BREAKER_THRESHOLD` (default `5`) consecutive infrastructure errors, `judgeOrchestrator` opens the circuit breaker, pauses ranked matchmaking, voids affected active matches without rating penalty, and sends an `ALERT_WEBHOOK_URL` webhook.
2. **Manual Investigation**:
   ```bash
   docker compose -f docker-compose.prod.yml ps judge0-server judge0-workers judge0-db judge0-redis
   docker compose -f docker-compose.prod.yml logs --tail=100 judge0-workers
   ```
3. **Restart Workers**:
   ```bash
   docker compose -f docker-compose.prod.yml restart judge0-workers judge0-server
   ```
4. Once `/about` responds `200`, the circuit breaker automatically probes (`HALF_OPEN`) after `JUDGE_CIRCUIT_BREAKER_COOLDOWN_MS` (default `30s`) and returns to `CLOSED`.

---

## 4. Moderation Procedures
### Void a Match (Roll Back Ratings)
- **Admin UI**: `/admin` → **Flagged Review** tab → click **Void** on the match.
- **API**: `POST /api/admin/matches/<MATCH_ID>/void` (requires admin JWT + TOTP if enabled).
  - Rolls back `ratings.<timeControl>`, `wins`/`losses`/`draws`, and marks status `voided`.

### Ban a User
- **Admin UI**: `/admin` → **Flagged Review** tab → click **Ban** next to the player.
- **API**: `POST /api/admin/users/<USER_ID>/ban`.
  - Sets `isBanned: true`; middleware & Socket.io immediately block logins, API calls, and queues.

### Toggle Maintenance Mode
- **Admin UI**: `/admin` → **Reports & Ops** tab → set message → **Enable Maintenance**.
- **API**: `POST /api/admin/system/maintenance` `{ "enabled": true, "message": "..." }`.

---

## 5. Secrets Rotation
1. **JWT_SECRET**: Rotating `JWT_SECRET` invalidates all active user access/refresh cookies immediately. Update `JWT_SECRET` in `server/.env.production` and run a rolling server restart.
2. **JUDGE0_API_KEY / EMAIL_API_KEY / SENTRY_DSN**: Update env file on host and rolling-restart `server` containers.
3. **Forced Single-User Session Invalidation**: Updating `password` (via Reset/Change Password) automatically increments `user.tokenVersion`, invalidating all existing cookies and sockets for that user without rotating `JWT_SECRET`.

---

## 6. MongoDB Backups & Restore Verification
### Automated Schedule (cron on host)
```cron
15 2 * * * MONGO_URI="mongodb://..." BACKUP_S3_BUCKET="gridlok-backups" /opt/gridlok/scripts/backup-mongo.sh >> /var/log/gridlok-backup.log 2>&1
```
- Daily backups retained 7 days; Sunday backups stored under `weekly/` and retained 4 weeks.

### Tested Restore Procedure
1. Pull latest archive from S3 (or local `/var/backups/gridlok`):
   ```bash
   ./scripts/restore-mongo.sh s3://gridlok-backups/daily/gridlok_daily_20261221_021500.gz mongodb://localhost:27017/gridlok_restore_test
   ```
2. Verify document counts (`users`, `problems`, `matches`, `dailychallenges`, `dailyattempts`) in `gridlok_restore_test` before pointing production URI.

---

## 7. Incident Checklist
1. Check `/health` (API process alive) and `/ready` (Mongo, Redis, Judge0 connectivity).
2. Inspect `/admin` → **Reports & Ops** live metrics (`queueDepth`, `waitMs.p95`, `execMs.p95`, `circuitState`).
3. If traffic spike or DB/Judge instability occurs, enable **Maintenance Mode** in `/admin` immediately to halt new ranked queues cleanly.
4. Tail JSON logs (`docker compose -f docker-compose.prod.yml logs -f server`) filtering by `reqId`.
5. Post status update via `/admin` → **Global Status Banner**.
6. After resolution, disable Maintenance Mode, document root cause, and void any broken matches if needed.

---

## 8. Redis Durability & Chaos Recovery Drills

All app Compose stacks (`docker-compose.yml`, `docker-compose.single-vm.yml`, `docker-compose.prod.yml`, `docker-compose.staging.yml`) configure app Redis separately from Judge0 Redis with:
- `--appendonly yes --appendfsync everysec`
- `--maxmemory 256mb` (or `512mb`) + `--maxmemory-policy noeviction`
- Named volume (`redis_data:/data` or `redis_staging_data:/data`)

### Automated Drill Suite (`node --test tests/chaosRecovery.test.js`)
1. **Redis Restart Mid-Match (AOF):** Restarting app Redis while an active match is running preserves `gridlok:match:live:<id>` and anti-cheat list keys from AOF. Calling `recoverActiveMatchesOnBoot()` resumes timers without losing live progress.
2. **Redis Wipe / Partial State Mid-Match:** Flushing Redis or corrupting live state triggers `validateLiveMatchState(liveState, dbMatch) === false`. Boot recovery voids the affected match cleanly (`status: 'voided'`, `resultReason: 'server-restart'`, zero Elo change) and emits `match:end` to both players. Partial live state is never scored.
3. **API Process Kill Mid-Match (`SIGKILL`):** Killing the API process unexpectedly leaves active match state intact in Mongo + Redis AOF. The replacement API container automatically runs `recoverActiveMatchesOnBoot()` on startup, resuming surviving active matches and timers seamlessly.

### Live Container Drill Commands (Staging)
```bash
# (a) Redis restart mid-match
docker compose -f docker-compose.single-vm.yml restart redis

# (b) API kill mid-match
docker compose -f docker-compose.single-vm.yml kill -s SIGKILL api && docker compose -f docker-compose.single-vm.yml up -d api

# (c) Simulated Redis wipe (verifies clean match void on API restart)
docker compose -f docker-compose.single-vm.yml exec redis redis-cli FLUSHALL && docker compose -f docker-compose.single-vm.yml restart api
```

