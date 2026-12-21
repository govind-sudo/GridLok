# GridLok

Competitive 1v1 DSA platform where two players solve typed coding problems in timed matches (`5 / 10 / 20` min) with Elo rating updates, Practice mode, Friend Challenges, and automated anti-cheat review.

## Project Structure

```text
GRIDLOK/
├── docker-compose.yml      # Self-hosted Judge0 (Postgres + Redis) & app Redis
├── client/                 # React (Vite) + Tailwind CSS + Monaco Editor
│   └── src/
│       ├── api/            # Axios (httpOnly cookie refresh) & Socket.io client
│       ├── components/     # Navbar, ProtectedRoute, AdminRoute, RatingChart
│       ├── context/        # AuthContext
│       ├── pages/          # Home, Login, Lobby, Practice, Match, Challenge, Profile, PublicProfile, Leaderboard, Settings, Admin
│       └── utils/          # Tier badges & Web Audio sound effects
└── server/                 # Node.js (ESM) + Express + Mongoose + Socket.io + Redis
    ├── middleware/         # Cookie/Bearer JWT auth, admin guard, Zod validator, rate limiters
    ├── models/             # User, Problem, Match, Submission, Challenge
    ├── routes/             # auth, problems, matches, leaderboard, users, challenges, admin, health
    ├── seeds/              # 120 verified DSA problems (`npm run seed` / `npm run verify-problems`)
    └── services/           # Judge0 queue + language drivers, anti-cheat, matchmaking, Elo, Redis, Pino logger
```

## Prerequisites

- Node.js v18+
- MongoDB (local or MongoDB Atlas)
- Docker & Docker Compose (optional, for self-hosted Judge0 and Redis)

## Environment Variables

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`:

- **Auth & Security**: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN` (`15m`), `JWT_REFRESH_EXPIRES_IN` (`7d`), `CLIENT_URL` (comma-separated allowed CORS origins), `ADMIN_EMAILS` (comma-separated emails auto-assigned `role: admin` on signup).
- **Judge0**:
  - Public CE: `JUDGE0_API_URL=https://ce.judge0.com` (leave `JUDGE0_API_KEY` blank)
  - RapidAPI: `JUDGE0_API_URL=https://judge0-ce.p.rapidapi.com` + `JUDGE0_API_KEY=<rapidapi_key>`
  - Self-hosted Docker: `JUDGE0_API_URL=http://localhost:2358` + optional `JUDGE0_API_KEY`
  - Concurrency controls: `JUDGE0_MAX_CONCURRENCY=4`, `JUDGE0_MAX_QUEUE=25`
- **Redis Scaling (optional)**: `REDIS_URL=redis://localhost:6379` (leave blank for automatic in-memory fallback).

## Running Locally

```bash
# 1. Server
cd server
npm install
npm run seed
npm run dev

# 2. Client
cd client
npm install
npm run dev
```

## Deployment & Self-Hosted Judge0 (Docker)

1. Start Judge0 (with Postgres & Redis) and app Redis:
   ```bash
   docker compose up -d
   ```
2. Set `JUDGE0_API_URL=http://localhost:2358` and `REDIS_URL=redis://localhost:6379` in `server/.env`.
3. Set `NODE_ENV=production` in `server/.env` (enables `secure` httpOnly cookies and disables dev-only bot matches), configure `CLIENT_URL` to your frontend domain, and run:
   ```bash
   cd client && npm run build
   cd ../server && npm start
   ```
4. Health check: `GET /health` (or `/api/health`) reports database status, Redis status (`connected` / `fallback-memory` / `disabled`), and uptime.

## Visual Assets & Licenses

- **Rank Crests, Avatar Frames & 48 Character Portraits**: 100% original custom SVG vector assets authored for GridLok (`client/src/components/ui/RankCrest.jsx`, `Avatar.jsx`, `config/avatars.js`).
- **Icons**: [Lucide Icons](https://lucide.dev/) (`lucide-react`, ISC License).
- **Audio**: Original synthesized Web Audio API sound cues (`client/src/utils/sound.js`).
