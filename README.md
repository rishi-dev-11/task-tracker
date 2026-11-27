# ChronoTask — Task & Time Tracking Application

A full-stack, security-first Task and Time Tracking application built with **FastAPI**, **PostgreSQL 17**, **SQLAlchemy 2.x**, **Alembic**, and **Next.js (App Router)**.

---

## Product Features

- **Authentication & Timezone Preferences**: Registration, login, logout, and IANA timezone configuration (`PATCH /api/v1/users/me`), auto-detecting the browser's timezone on signup.
- **Task Management (`/tasks`, `/tasks/[id]`)**: Create, search, filter, sort, paginate, update, and soft-delete tasks with status workflows (`pending`, `in_progress`, `completed`), total tracked duration, and active-timer indicators.
- **Resilient Natural-Language Input**: Preserves `raw_input` verbatim and supports optional AI enhancement (`POST /api/v1/tasks/enhance`) with a 5-second timeout and deterministic heuristic fallback (`ai_enhanced: false`) when `AI_API_KEY` is unset or unavailable.
- **Server-Reconciled Time Tracking (`/time-logs`)**: Transactional start/stop timers, idempotent same-task start, strict single-active-timer conflict (`409`), live `HH:MM:SS` active-timer bar across protected pages, and automatic state restoration on page reload using `server_now` clock-skew reconciliation.
- **Timezone-Aware Daily Summary (`/dashboard`)**: Local calendar day KPIs, distinct tasks worked, status counts, per-task breakdown, and recent activity with accurate midnight-crossing session splitting.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), TypeScript (`strict: true`), Tailwind CSS, TanStack Query, React Hook Form + Zod, Vitest |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (async + `asyncpg`), Alembic, `pwdlib[argon2]`, PyJWT, `tzdata` |
| Database | PostgreSQL 17 (`docker-compose.yml` `db` service) |

---

## Architecture & Data Integrity

1. **HttpOnly Cookie + Double-Submit CSRF Auth**:
   - Login/registration issues an `HttpOnly`, `SameSite=Lax` JWT cookie (`access_token`) and a readable `csrf_token` cookie.
   - Next.js proxies `/api/v1/*` to FastAPI (`next.config.ts` rewrites) so cookies remain first-party.
   - `CSRFMiddleware` enforces constant-time `X-CSRF-Token` header verification on all mutating (`POST`, `PATCH`, `DELETE`) requests.
   - `get_current_user` derives identity strictly from the verified cookie—never from client-supplied user IDs.
2. **Soft-Deleted Tasks & Historical Time-Log Preservation**:
   - `time_logs.task_id` uses `ON DELETE RESTRICT` (no cascade delete).
   - `DELETE /api/v1/tasks/{task_id}` atomically stops any active timer (`ended_at = now(utc)`) and sets `tasks.deleted_at = now(utc)`, preserving historical `time_logs` for reporting.
3. **Database-Level Timer Invariants**:
   - `chk_time_logs_ended_after_started`: `CHECK (ended_at IS NULL OR ended_at > started_at)`.
   - `uq_time_logs_one_active_per_user`: `CREATE UNIQUE INDEX ... ON time_logs (user_id) WHERE ended_at IS NULL`.
   - `POST /api/v1/tasks/{task_id}/timer/start` locks the user row (`SELECT ... FOR UPDATE`) to serialize concurrent start requests.
4. **Timezone-Aware Midnight-Splitting Summaries**:
   - `GET /api/v1/summaries/daily` converts the requested local calendar day in `ZoneInfo(user.timezone)` into `[day_start_utc, day_end_utc)` and clamps every overlapping session to that window.

---

## Local Setup

### 1. Environment Variables

Copy `.env.example` to `.env` at the repository root and set strong values:

```bash
cp .env.example .env
```

Key variables:
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- `DATABASE_URL`, `TEST_DATABASE_URL`
- `JWT_SECRET_KEY` (at least 16–32 random characters)
- `COOKIE_SECURE` (`false` for local HTTP, `true` for production HTTPS)
- `CORS_ORIGINS` (e.g. `http://localhost:3000`)
- `AI_API_KEY` (optional; deterministic fallback is used if omitted)
- `BACKEND_INTERNAL_URL` (used by Next.js rewrite proxy, e.g. `http://localhost:8000`)

### 2. Start PostgreSQL & Run Migrations

```bash
docker compose up -d db --wait
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
```

### 3. Start Backend & Frontend

```bash
# Terminal 1 (Backend on :8000)
cd backend
uvicorn app.main:app --reload --port 8000

# Terminal 2 (Frontend on :3000)
cd frontend
npm install
npm run dev
```

### 4. Optional Demo Seed Script (Manual Only)

For reviewer convenience in local/staging environments (never auto-run in production):

```bash
cd backend
python -m scripts.seed_demo
```

Creates `demo@example.com` / `DemoPass123!` with sample tasks and multi-day time logs.

---

## Running Tests & Quality Checks

### Backend (`backend/`)

```bash
ruff check .
mypy app tests
pytest -v
```

### Frontend (`frontend/`)

```bash
npm test
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
```

---

## Deployment Instructions

- **Live URL**: *Pending deployment* (configure Render + Vercel below to publish).
- **Backend (Render / Railway)**:
  - Use `render.yaml` or `backend/Dockerfile`.
  - Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
  - Set `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `DATABASE_URL` (Managed PostgreSQL), `JWT_SECRET_KEY`, and `CORS_ORIGINS`.
- **Frontend (Vercel)**:
  - Root directory: `frontend` (`frontend/vercel.json` included).
  - Set `BACKEND_INTERNAL_URL` to your deployed Render/Railway backend URL so `/api/v1/*` rewrites proxy cleanly over HTTPS.
