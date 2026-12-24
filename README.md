# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

Production-ready full-stack real-time cricket platform built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **MongoDB + Mongoose**, **native WebSockets (`ws`)**, optional **Redis Pub/Sub**, and grounded **Gemini / Groq AI** services (with deterministic offline fallbacks).

---

## Architecture Overview

```mermaid
flowchart LR
  Fans["Web / Mobile Fans (React + Vite)"]
  Admin["Admin Dashboard"]
  API["Express REST API (/api/*)"]
  WS["WebSocket Engine (/ws?matchId=demo&since=SEQ)"]
  Sim["Serialized Ball Simulator"]
  PubSub["Pub/Sub Bus (Local EventEmitter / Redis)"]
  DB[("MongoDB Atlas / Local")]
  AI["Gemini / Groq AI (Async + Grounded Fallbacks)"]

  Fans -->|REST| API
  Admin -->|Admin JWT| API
  Fans <-->|WS + Replay| WS
  Sim -->|1. Atomic seq + Persist Ball| DB
  Sim -->|2. Publish Ball| PubSub
  PubSub --> WS
  Sim -.->|3. Non-blocking Async| AI
  AI -.->|Update Commentary| DB
  AI -.->|Broadcast commentary evt| PubSub
  API --> DB
  API --> AI
```

### Real-Time Protocol Note (Native WebSockets vs Socket.IO)
The backend uses native RFC 6455 WebSockets (`ws`) mounted at the exact endpoint **`/ws?matchId=demo&since=SEQ`** so both browser clients and raw WebSocket test clients connect directly with zero handshake overhead. On reconnect with `since=SEQ`:
1. The client enters `replaying` state; live broadcasts are buffered in memory.
2. Missed persisted balls (`seq > since`) are streamed from MongoDB in ascending `seq` order.
3. Buffered live balls with `seq > lastSentSeq` are flushed in ascending order, deduplicated strictly by `seq`.
4. The client switches to `live` mode — guaranteeing **zero missed balls and zero duplicates**.

### 100,000 Concurrent Fans Scaling Strategy
- **Stateless Horizontal Scaling**: Set `REDIS_URL` to automatically enable Redis Pub/Sub fan-out across multiple Node.js WebSocket server instances behind a load balancer.
- **Persist-First Broadcast**: Balls are allocated atomically via MongoDB `$inc` (`Match.lastSeq`) + per-match mutex + unique compound index `{ matchId: 1, seq: 1 }` and written to MongoDB **before** broadcasting.
- **Single-Serialization Broadcast**: Payloads are JSON-serialized once per delivery per node before fan-out to open room sockets.
- **Replay Efficiency**: Indexed `{ matchId: 1, seq: 1 }` cursor-batched reads keep reconnection bursts fast even under heavy churn.
- **Backpressure & Health**: 30s WebSocket heartbeat ping/pong cleans dead sockets; `WS_MAX_CONNECTIONS` enforces bounded memory per node.

---

## Folder Structure

```
g:\MERN\
├── backend\
│   ├── src\
│   │   ├── config\          # env & MongoDB connection
│   │   ├── models\          # User, Match, Ball, Prediction, ChatMessage
│   │   ├── middleware\      # JWT auth, role guard, Zod validation, rate limiter, error handler
│   │   ├── services\        # scoreboard, simulator, prediction, chat, ai, matchStats, pubsub, seed
│   │   ├── ws\              # /ws server with reconnect replay & heartbeat
│   │   ├── controllers\     # auth, match, prediction, chat, ask
│   │   ├── routes\          # health, auth, match routes
│   │   ├── utils\           # logger, AppError, cricketData
│   │   ├── app.js
│   │   └── server.js
│   ├── tests\
│   │   ├── unit\            # scoreboard, predictions, moderation/AI grounding
│   │   ├── integration\     # API contract & 50-client WS fan-out + replay tests
│   │   └── helpers\         # mongodb-memory-server test harness
│   ├── .env.example
│   └── package.json
├── frontend\
│   ├── src\
│   │   ├── api\             # Axios client & endpoint wrappers
│   │   ├── context\         # AuthContext (JWT session + role)
│   │   ├── hooks\           # useMatchSocket, useMatchData
│   │   ├── components\      # Navbar, ScoreboardCard, BallPill, CommentaryList, PredictionPanel, etc.
│   │   └── pages\           # All 10 required pages
│   ├── .env.example
│   └── package.json
└── package.json
```

---

## Database Schema & Indexes

| Model | Key Fields | Critical Indexes |
| --- | --- | --- |
| `User` | `name`, `email`, `passwordHash` (`select: false`), `role` (`fan` \| `admin`) | `{ email: 1 }` unique |
| `Match` | `matchId`, `teams`, `cycle`, `currentInnings`, `target`, `innings[]`, `lastSeq` | `{ matchId: 1 }` unique |
| `Ball` | `matchId`, `seq`, `cycle`, `innings`, `over`, `ball`, `isLegal`, `eventType`, `totalRuns`, `batsman`, `bowler`, `scoreboard`, `commentary`, `aiCommentary`, `commentarySource` | `{ matchId: 1, seq: 1 }` unique, `{ matchId: 1, cycle: 1, innings: 1, over: 1, seq: 1 }` |
| `Prediction` | `matchId`, `cycle`, `userId`, `innings`, `over`, `bucket` (`0-5`\|`6-10`\|`11+`), `actualRuns`, `points`, `status` | `{ matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 }` unique |
| `ChatMessage` | `matchId`, `userId`, `userName`, `userRole`, `text`, `moderationStatus`, `moderationSource`, `timestamp` | `{ matchId: 1, timestamp: -1 }` |

---

## Mandatory API Contract

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates `fan` user, returns `{ token, user }` (201). Public signup never escalates to `admin`. |
| `POST` | `/api/auth/login` | Public | Authenticates user, returns `{ token, user }` (200). |
| `GET` | `/api/matches` | Public | Lists matches including always-live `demo` with full scoreboard snapshot. |
| `GET` | `/api/matches/:id/balls?since=:seq` | Public | Returns balls with `seq > since` in ascending order. |
| `POST` | `/api/matches/:id/predictions` | Fan/Admin | `{ innings, over, bucket }`. Rejects duplicates & started overs with `409`. |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked fan prediction leaderboard (10 exact / 3 adjacent / 0 otherwise). |
| `POST` | `/api/matches/:id/chat` | Fan/Admin | Max 5 msgs / 10s (`429`). AI/rule moderation blocks abuse (`422`). Persists & broadcasts. |
| `POST` | `/api/matches/:id/ask` | Public | `{ question }`. Grounded strictly in MongoDB-computed match facts. |
| `POST` | `/api/matches/:id/simulate` | Admin only | Triggers an immediate delivery (`401`/`403` for non-admins). |

Additional helper endpoints: `GET /api/auth/me`, `GET /api/matches/:id`, `GET /api/matches/:id/stats`, `GET /api/matches/:id/chat`, `GET /api/matches/:id/predictions/me`, `GET /api/admin/status` (admin only).

---

## Getting Started

### 1. Prerequisites
- Node.js 20+ (tested on v22.13.1)
- MongoDB (local or MongoDB Atlas URI)
- Optional: Gemini API key or Groq API key (app works fully offline using deterministic fallbacks when omitted)
- Optional: Redis URL for multi-instance WebSocket scaling

### 2. Configure Environment

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key backend variables in `backend/.env`:
- `MONGODB_URI` — MongoDB Atlas or local URI (`mongodb://127.0.0.1:27017/krikbuzz_live`)
- `JWT_SECRET` — Strong random signing secret (required in production)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — Seeded admin login created automatically on startup
- `BALL_INTERVAL_MS` — Demo match delivery interval (default `3000` ms)
- `GEMINI_API_KEY` or `GROQ_API_KEY` — Optional AI provider keys (`AI_PROVIDER=auto|gemini|groq|none`)
- `REDIS_URL` — Optional Redis Pub/Sub URL for horizontal scaling

### 3. Install & Run

```bash
# Install dependencies
npm --prefix backend install
npm --prefix frontend install

# Start backend (API + Simulator + WebSocket server on http://localhost:5000)
npm run dev:backend

# Start frontend (Vite dev server on http://localhost:5173)
npm run dev:frontend
```

### 4. Default Seeded Admin Credentials
- **Email**: `admin@krikbuzz.live`
- **Password**: `Admin@12345` *(change via `.env` before deploying to production)*

---

## Running Tests

Tests use an isolated in-memory MongoDB instance (`mongodb-memory-server`), so they run cleanly without modifying your live database:

```bash
# Run all unit + API contract + 50-client WebSocket load/replay tests
npm test

# Run only unit tests
npm --prefix backend run test:unit

# Run only WebSocket 50-client fan-out & reconnect replay test
npm run test:ws

# Production frontend build check
npm run build:frontend
```
