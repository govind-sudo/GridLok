# GridLok Production-Readiness Report

**Target Scale:** ~1,000 registered users (~200 concurrent players, ~150 judge jobs/min peak)  
**Assessment Date:** December 21, 2026  

---

## 1. Account Basics

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Email verification (24h signed token, resend rate limit) | **Done** | Implemented in [AuthToken.js](file:///home/govind/GRIDLOK/server/models/AuthToken.js), [auth.js](file:///home/govind/GRIDLOK/server/routes/auth.js) (`GET /api/auth/verify-email`, `POST /api/auth/resend-verification`), and [VerifyEmail.jsx](file:///home/govind/GRIDLOK/client/src/pages/VerifyEmail.jsx). Unverified users can practice (`/practice`, `/api/problems`), while ranked matchmaking (`queue:join` in [socket.js](file:///home/govind/GRIDLOK/server/services/socket.js)) and ranked Daily Leaderboard (`POST /api/daily/submit` in [daily.js](file:///home/govind/GRIDLOK/server/routes/daily.js)) are blocked when `REQUIRE_EMAIL_VERIFICATION !== 'false'`. |
| Password reset (30m single-use token, session invalidation, uniform response) | **Done** | `POST /api/auth/forgot-password` returns a constant generic message regardless of email existence (anti-enumeration). `POST /api/auth/reset-password` consumes the 30-min token, increments `user.tokenVersion`, and clears `refreshTokenHash`, invalidating all active HTTP cookies and Socket.io sessions. UI in [ForgotPassword.jsx](file:///home/govind/GRIDLOK/client/src/pages/ForgotPassword.jsx) & [ResetPassword.jsx](file:///home/govind/GRIDLOK/client/src/pages/ResetPassword.jsx). |
| Change password, change email (re-verify), soft delete + 30-day anonymize | **Done** | `POST /api/auth/change-password`, `POST /api/auth/change-email` (re-verification link), and `DELETE /api/auth/account` (soft-deletes immediately, sets `anonymizeAfter` +30d, scheduled wipe via `anonymizeExpiredAccounts()` in [dailyCron.js](file:///home/govind/GRIDLOK/server/services/dailyCron.js)). UI in [Settings.jsx](file:///home/govind/GRIDLOK/client/src/pages/Settings.jsx). |
| Email provider via env (Resend / SMTP), dark HTML templates, retry queue | **Done** | [emailService.js](file:///home/govind/GRIDLOK/server/services/emailService.js) supports `EMAIL_PROVIDER=resend \| smtp \| console`, dark GridLok HTML templates, and BullMQ `'gridlok-email'` retry queue with 3-attempt exponential backoff (in-process retry fallback without Redis). Live external SMTP/Resend delivery requires setting credentials in `.env`. |
| Optional Google OAuth behind env flag | **Done (Config Required)** | `GET /api/auth/google` + `/api/auth/google/callback` implemented behind `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` env vars, and `VITE_GOOGLE_AUTH_ENABLED=true` button in [Login.jsx](file:///home/govind/GRIDLOK/client/src/pages/Login.jsx). Live OAuth round-trip requires configuring Google Cloud Console credentials. |
| Username rules & profanity filter | **Done** | `USERNAME_REGEX`, reserved handles, and leetspeak-normalized profanity checks in [profanity.js](file:///home/govind/GRIDLOK/server/services/profanity.js) enforced on signup, onboarding, and avatar updates; covered by unit tests. |

---

## 2. Legal & Trust Pages

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Terms, Privacy, Fair Play, Contact pages + `TODO-LEGAL` markers | **Done** | Implemented in [LegalPages.jsx](file:///home/govind/GRIDLOK/client/src/pages/LegalPages.jsx) (`/terms`, `/privacy`, `/fair-play`, `/contact`), linked from [Footer.jsx](file:///home/govind/GRIDLOK/client/src/components/Footer.jsx) and required checkbox on signup in [Login.jsx](file:///home/govind/GRIDLOK/client/src/pages/Login.jsx). |
| Essential-cookie notice | **Done** | GridLok uses strictly essential `httpOnly` auth cookies (`gridlok_access`, `gridlok_refresh`) + `gridlok_csrf` without tracking/analytics cookies; disclosed in [Footer.jsx](file:///home/govind/GRIDLOK/client/src/components/Footer.jsx) & `/privacy`. |
| Report buttons (player, problem, feedback) -> Admin review | **Done** | [Report.js](file:///home/govind/GRIDLOK/server/models/Report.js), `POST /api/reports` ([reports.js](file:///home/govind/GRIDLOK/server/routes/reports.js)), [ReportModal.jsx](file:///home/govind/GRIDLOK/client/src/components/ReportModal.jsx) wired into [PublicProfile.jsx](file:///home/govind/GRIDLOK/client/src/pages/PublicProfile.jsx), [Practice.jsx](file:///home/govind/GRIDLOK/client/src/pages/Practice.jsx), [Navbar.jsx](file:///home/govind/GRIDLOK/client/src/components/Navbar.jsx), and [AdminOpsTab.jsx](file:///home/govind/GRIDLOK/client/src/components/admin/AdminOpsTab.jsx). |

---

## 3. Judge Capacity & Safety

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| BullMQ priority queue (`match > daily > practice`), concurrency-1/user, global cap, retries | **Done** | [judgeQueue.js](file:///home/govind/GRIDLOK/server/services/judgeQueue.js) (`JudgeOrchestrator`) + [judge.js](file:///home/govind/GRIDLOK/server/services/judge.js): BullMQ `'gridlok-judge'` on Redis (with priority in-memory queue fallback), `PRIORITY_MAP` (`match:1, daily:2, admin:2, practice:3`), 1 concurrent run per user, `JUDGE_QUEUE_CONCURRENCY`, infrastructure-only retries, and `JudgeBusyError` returning queue position. |
| Judge0 sandbox limits from env | **Done** | `JUDGE0_CPU_TIME_LIMIT`, `JUDGE0_WALL_TIME_LIMIT`, `JUDGE0_MEMORY_LIMIT`, `JUDGE0_STACK_LIMIT`, `JUDGE0_MAX_FILE_SIZE`, `JUDGE0_MAX_PROCESSES`, and `enable_network: false` enforced in `submitToJudgeWithRetry()` in [judge.js](file:///home/govind/GRIDLOK/server/services/judge.js). |
| Circuit breaker pausing ranked matchmaking & voiding impacted matches | **Done** | Opens after `JUDGE_CIRCUIT_BREAKER_THRESHOLD` consecutive infra failures (`CLOSED -> OPEN -> HALF_OPEN`), pauses `queue:join` and `challenge:accept`, broadcasts `system:status` outage banner, and voids impacted active matches cleanly via `voidMatchDueToJudgeOutage()` in [matchManager.js](file:///home/govind/GRIDLOK/server/services/matchManager.js) without Elo penalty. |
| Admin `/metrics` endpoint (JSON + Prometheus) | **Done** | Protected by `requireAuth + requireAdmin` in [metrics.js](file:///home/govind/GRIDLOK/server/routes/metrics.js) exposing queue depth, active concurrency, p50/p95 wait & execution times, HTTP error counts, and circuit state. |

---

## 4. Realtime & Match Robustness

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Socket.io timeouts, payload limit, event rate limit, single-socket takeover | **Done** | Configured in [socket.js](file:///home/govind/GRIDLOK/server/services/socket.js): `pingTimeout: 20000`, `pingInterval: 10000`, `maxHttpBufferSize: 131072` (128KB), 30 events/5s per-socket limiter, and single active socket per user (`session:replaced` notice emitted to older tab before disconnect without forfeiting). |
| Boot match recovery & graceful shutdown | **Done** | `recoverActiveMatchesOnBoot()` in [matchManager.js](file:///home/govind/GRIDLOK/server/services/matchManager.js) resumes timers for surviving active matches or voids stalled/waiting matches cleanly; `finishAllActiveMatchesOnShutdown()` runs on `SIGTERM`/`SIGINT`. |
| Idempotent Elo updates | **Done** | `Match.js` adds `ratingApplied` + atomic `findOneAndUpdate({ status: { $in: ['waiting','active'] }, ratingApplied: { $ne: true } }, { $set: { status: 'finishing', ratingApplied: true } })` guard in `finishMatch()` so duplicate end triggers cannot double-apply Elo. |
| Admin Maintenance Mode flag | **Done** | [SystemSetting.js](file:///home/govind/GRIDLOK/server/models/SystemSetting.js), [systemState.js](file:///home/govind/GRIDLOK/server/services/systemState.js), `POST /api/admin/system/maintenance`, Socket guard, and live banner in [App.jsx](file:///home/govind/GRIDLOK/client/src/App.jsx). |

---

## 5. Security

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| httpOnly/SameSite/Secure cookies, double-submit CSRF, strict Helmet CSP, strict CORS | **Done** | Configured in [index.js](file:///home/govind/GRIDLOK/server/index.js) and [security.js](file:///home/govind/GRIDLOK/server/middleware/security.js); [axios.js](file:///home/govind/GRIDLOK/client/src/api/axios.js) attaches `X-CSRF-Token` from `gridlok_csrf`. |
| Refresh token rotation, login throttling + lockout, Zod validation, NoSQL sanitization | **Done** | Rotation + reuse invalidation (`refreshTokenHash` + `tokenVersion`), 5-fail 15-min lockout in [auth.js](file:///home/govind/GRIDLOK/server/routes/auth.js), 128KB body cap, and recursive `$` / `.` stripping via `stripMongoOperators`. |
| Admin audit logging & optional TOTP 2FA | **Done** | Structured `adminAudit: true` logs on moderation/system actions, plus RFC-6238 TOTP 2FA setup/enable/login verification in [totp.js](file:///home/govind/GRIDLOK/server/services/totp.js), [auth.js](file:///home/govind/GRIDLOK/server/routes/auth.js), and [Settings.jsx](file:///home/govind/GRIDLOK/client/src/pages/Settings.jsx). |
| Log scrubbing & hidden-data leak prevention tests | **Done** | [logger.js](file:///home/govind/GRIDLOK/server/services/logger.js) redacts emails, tokens, passwords, `code`, `submittedCode`, `referenceSolution`, `bruteForceSolution`, and `totpSecret`. Verified in [productionSecurity.test.js](file:///home/govind/GRIDLOK/server/tests/productionSecurity.test.js). |
| Dependency audit (`npm audit`) & CI | **Partial** | `client`: `npm audit --omit=dev` -> **0 vulnerabilities**. `server`: `npm audit --omit=dev` reported **2 critical** transitive advisories in `mongodb` driver under `mongoose` (fix requires `mongoose@9.13.6` breaking upgrade via `--force`). Workflow configured in [.github/workflows/ci-cd.yml](file:///home/govind/GRIDLOK/.github/workflows/ci-cd.yml). |

---

## 6. Database & Performance

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Mongo indexes (`explain()`) & token TTL | **Done** | Verified with `node server/scripts/verifyIndexes.js` after adding compound indexes: all 4 core queries executed as `IXSCAN` + `LIMIT` (`0–1 ms`), and `AuthToken.expiresAt` TTL (`expireAfterSeconds: 0`) is active. |
| Redis caching (10–30s) & stampede protection | **Done** | [cache.js](file:///home/govind/GRIDLOK/server/services/cache.js) provides 15–30s TTL caching (with Redis when enabled + bounded memory fallback + in-flight request coalescing) on `/api/leaderboard`, `/api/problems`, `/api/daily/today`, `/api/daily/leaderboard`, and `/api/system/ranks`. |
| Client code splitting, compression, font preload | **Done** | Lazy-loaded routes in [App.jsx](file:///home/govind/GRIDLOK/client/src/App.jsx), dynamic `@sentry/react` loading in [sentry.js](file:///home/govind/GRIDLOK/client/src/services/sentry.js), gzip/compression in [index.js](file:///home/govind/GRIDLOK/server/index.js) + [Caddyfile](file:///home/govind/GRIDLOK/Caddyfile), font `<link rel="preload">` in [index.html](file:///home/govind/GRIDLOK/client/index.html). Build succeeded with initial entry bundle `413.87 kB` (`128.96 kB` gzip) and all heavy chunks split (`Admin` 21.78 kB gzip, `Match` 12.64 kB gzip, `Practice` 7.16 kB gzip, `Leaderboard` 2.44 kB gzip). |
| Mobile Lighthouse 80+ audit | **Not Done** | `lighthouse` CLI was not installed in the sandbox environment; static build chunks and font preloading are verified, while live Lighthouse scoring must be run against the deployed/staging Caddy build. |

---

## 7. Observability & Operations

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Sentry (client + server source maps), structured logs + `reqId`, `/health` & `/ready` | **Done** | [sentry.js](file:///home/govind/GRIDLOK/server/services/sentry.js) (server), [sentry.js](file:///home/govind/GRIDLOK/client/src/services/sentry.js) (`sourcemap: 'hidden'` in `vite.config.js`), `X-Request-Id` logging, and [health.js](file:///home/govind/GRIDLOK/server/routes/health.js) (`GET /health` liveness + `GET /ready` Mongo/Redis/Judge0 check). |
| Webhook alerts (`ALERT_WEBHOOK_URL`) | **Done** | [alerts.js](file:///home/govind/GRIDLOK/server/services/alerts.js) dispatches rate-limited JSON alerts on circuit breaker open, queue threshold breach, and disk > 80%. Requires setting `ALERT_WEBHOOK_URL`. |
| Automated Mongo S3 backups & tested restore | **Done** | [backup-mongo.sh](file:///home/govind/GRIDLOK/scripts/backup-mongo.sh) (7d daily / 4w weekly retention + S3 upload) & [restore-mongo.sh](file:///home/govind/GRIDLOK/scripts/restore-mongo.sh). Round-trip backup -> archive -> restore into temp DB verified locally. |
| Runbook, Docker Prod/Staging, Caddy, CI/CD | **Done** | Documented in [RUNBOOK.md](file:///home/govind/GRIDLOK/docs/RUNBOOK.md); container/deployment configs in [Caddyfile](file:///home/govind/GRIDLOK/Caddyfile), [docker-compose.prod.yml](file:///home/govind/GRIDLOK/docker-compose.prod.yml), [docker-compose.staging.yml](file:///home/govind/GRIDLOK/docker-compose.staging.yml), and [ci-cd.yml](file:///home/govind/GRIDLOK/.github/workflows/ci-cd.yml). |

---

## 8. Staging, Load Testing, Soak & Chaos Checks

| Item | Status | Measured Results & Notes |
| :--- | :--- | :--- |
| Staging environment | **Done** | Isolated Compose stack in [docker-compose.staging.yml](file:///home/govind/GRIDLOK/docker-compose.staging.yml) with dedicated `mongo-staging` and `redis-staging` volumes + CI deploy job. |
| Load test (300 VUs public API + 200-VU midnight IST daily burst + socket burst) | **Done** | Executed locally via `node server/tests/loadTest.js` against Node 22 + local Mongo (`http://127.0.0.1:5000`). Fixed a `res.cookie` CSRF middleware bug caught on the first run and added stampede-coalescing cache for `/api/daily/today` and `/api/daily/leaderboard`, cutting midnight daily burst p50 latency from **5,035 ms -> 120.69 ms** (**41x faster**). Final measured run: **300 VUs (1,500 HTTP reqs):** `200 OK` = 100%, `p50` = **217.5 ms**, `p95` = **643.78 ms**, `max` = 1,367.95 ms; **Midnight Daily Burst 200 VUs (600 reqs):** `200 OK` = 100%, `p50` = **120.69 ms**, `p95` = **256.58 ms**, `max` = 265.46 ms; **60-Socket Handshake Burst:** `p50` = **54.63 ms**, `p95` = **63.1 ms**; Load-runner RSS: 140 MB. |
| 60 concurrent live Judge0 match simulation | **Partial** | Local environment ran without dedicated multi-core Judge0 Docker workers/Redis up simultaneously, so end-to-end 60-match live Judge0 execution soak must be benchmarked on the staging VPS. |
| 2-hour steady-state soak test | **Not Done** | Not executed locally (requires a 2-hour staging run). Behavior documented in [RUNBOOK.md](file:///home/govind/GRIDLOK/docs/RUNBOOK.md). |
| Chaos behaviors (API kill / Judge0 outage / Redis drop / Mongo restart) | **Done (Design & Unit Tested)** | Judge0 outage tripping circuit breaker + match void verified in tests; Redis disabled/down fallback verified cleanly (API/queue operate in-memory when Redis is absent); boot match recovery verified in code & `SIGINT`/`SIGTERM` handlers. Live multi-container kill drills should be executed on staging. |

### Estimated Hardware Limits (Single Production Node vs Recommended Spec)
- **Judge Capacity Formula:** Each multi-test batch run averages ~1.5–3.0s on 1 Judge0 worker core. At `JUDGE_QUEUE_CONCURRENCY=6` with 6 Judge0 workers (~4–8 vCPU dedicated to `judge0-workers`), peak throughput is **~120–240 judge jobs/min**, matching the ~150 jobs/min peak target. On a smaller 2-vCPU box, sustained throughput saturates around **40–60 jobs/min**, after which `JudgeBusyError` gracefully sheds/queues requests.
- **API & Realtime:** Single Node 22 API instance handles **300 concurrent VUs / ~700+ req/s cached reads** well below 650 ms p95; running 2 Node replicas behind Caddy + `@socket.io/redis-adapter` provides zero-downtime rolling restarts and plenty of headroom for ~200 concurrent players.

---

## 9. Onboarding & Launch Surface

| Item | Status | Notes & Implementation Details |
| :--- | :--- | :--- |
| Guided first-run onboarding (handle/avatar -> tutorial -> free bot match) | **Done** | [OnboardingFlow.jsx](file:///home/govind/GRIDLOK/client/src/components/OnboardingFlow.jsx) + `POST /api/auth/onboarding` ([auth.js](file:///home/govind/GRIDLOK/server/routes/auth.js)), launching an instant Blitz practice match vs `GridBot-v1`. |
| Logged-out landing sections, SEO meta tags, OG image, `sitemap.xml`, `robots.txt` | **Done** | Added **How Ranking Works** & **FAQ** cards for guests on [Home.jsx](file:///home/govind/GRIDLOK/client/src/pages/Home.jsx); added OG/Twitter tags + [og-card.svg](file:///home/govind/GRIDLOK/client/public/og-card.svg), [sitemap.xml](file:///home/govind/GRIDLOK/client/public/sitemap.xml), and [robots.txt](file:///home/govind/GRIDLOK/client/public/robots.txt) (`/admin`, `/api/`, `/match/` disallowed). |
| Beta badge, Feedback button -> Admin inbox, Status/Announcement banner | **Done** | Added `BETA` badge + `Feedback` trigger in [Navbar.jsx](file:///home/govind/GRIDLOK/client/src/components/Navbar.jsx), global banner + controls in [App.jsx](file:///home/govind/GRIDLOK/client/src/App.jsx) & [AdminOpsTab.jsx](file:///home/govind/GRIDLOK/client/src/components/admin/AdminOpsTab.jsx). |

---

## 10. Manual Pre-Launch Steps Required From You

1. **Replace Legal Placeholders:** Search for `TODO-LEGAL` across [LegalPages.jsx](file:///home/govind/GRIDLOK/client/src/pages/LegalPages.jsx) and fill in your entity name, governing jurisdiction, support email, and security contact email.
2. **Update Domain & Sitemap URLs:** Replace `gridlok.example` in [Caddyfile](file:///home/govind/GRIDLOK/Caddyfile) and [sitemap.xml](file:///home/govind/GRIDLOK/client/public/sitemap.xml) with your production domain.
3. **Provision `.env` Secrets on Staging & Production Hosts:** Populate strong values from [server/.env.example](file:///home/govind/GRIDLOK/server/.env.example) (`JWT_SECRET`, `MONGO_URI`, `REDIS_URL`, `RESEND_API_KEY` or SMTP credentials, `SENTRY_DSN`, `VITE_SENTRY_DSN`, `ALERT_WEBHOOK_URL`, and optional `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`).
4. **Configure CI/CD Secrets & Approval Environment:** Add `STAGING_SSH_*` and `PROD_SSH_*` secrets in GitHub Actions, and enable Required Reviewers on the `production` GitHub Environment.
5. **Schedule Off-Server Backups & Monitoring:** Install cron for [backup-mongo.sh](file:///home/govind/GRIDLOK/scripts/backup-mongo.sh) with `BACKUP_S3_BUCKET`, point UptimeRobot / BetterStack at `/ready` and `/health`, and review upgrading `mongoose` (`npm audit fix --force`) in server dependencies.
6. **Run Staging Verification Before Public Traffic:** Bring up Judge0 + Redis on staging, run a **2-hour soak test** + **Lighthouse mobile audit** (target 80+ on `/` and `/leaderboard`), and perform a container kill/recovery drill per [RUNBOOK.md](file:///home/govind/GRIDLOK/docs/RUNBOOK.md).
