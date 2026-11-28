# ChronoTask — Task & Time Tracking Application

A full-stack, security-first Task and Time Tracking application built with **FastAPI**, **PostgreSQL 17**, **SQLAlchemy 2.x**, **Alembic**, and **Next.js (App Router)**.

---

## Product Features

- **Authentication & Timezone Preferences**: Registration, login, logout, and IANA timezone configuration (`PATCH /api/v1/users/me`), auto-detecting the browser's timezone on signup.
- **Task Management (`/tasks`, `/tasks/[id]`)**: Create, search, filter, sort (`created_at`, `total_tracked_seconds`, `title`, `status`), paginate, update, and permanently delete tasks (`ON DELETE CASCADE`) with status workflows (`pending`, `in_progress`, `completed`), total tracked duration, and active-timer indicators.
- **Resilient Natural-Language Input**: Preserves `raw_input` verbatim and supports optional AI enhancement (`POST /api/v1/tasks/enhance`) with a 5-second timeout and deterministic local NLP fallback (`enhanced_by_ai: false`) when `GEMINI_API_KEY` / `OPENAI_API_KEY` is unset or unavailable.
- **Server-Reconciled Time Tracking (`/time-logs`)**: Transactional start/stop timers, idempotent same-task start, strict single-active-timer conflict (`409`), live `HH:MM:SS` active-timer bar (`<LiveElapsedClock />`) across protected pages, automatic `server_now` clock-skew reconciliation, and CSV export.
- **Timezone-Aware Daily Summary (`/dashboard`)**: Local calendar day KPIs, interactive 7-Day Productivity pill-track chart, distinct tasks worked, status counts, per-task breakdown, and recent activity with accurate midnight-crossing session splitting.

---

## Architecture & Engineering Docs

| Document | Description |
|---|---|
| [01 — Product Requirements (PRD)](docs/01-PRD.md) | Problem statement, user journeys, functional & non-functional requirements |
| [02 — System Architecture](docs/02-ARCHITECTURE.md) | Mermaid system topology, Auth/CSRF flow, zero-drift timer architecture |
| [03 — Tech Stack & ADRs](docs/03-TECH-STACK.md) | Stack inventory and Architecture Decision Records |
| [04 — ERD & Database](docs/04-ERD-DATABASE.md) | Mermaid ERD, `ON DELETE CASCADE` FKs, constraints, indexes, migrations |
| [05 — Data Flow Diagrams](docs/05-DFD.md) | Level 0 & Level 1 DFDs for Auth, AI Enhance, Timers, and Summaries |
| [06 — REST API Spec](docs/06-API-SPEC.md) | Complete `/api/v1` endpoint, rate-limit, schema, and status code reference |
| [07 — Security & Testing](docs/07-SECURITY-AND-TESTING.md) | Security hardening matrix, test coverage, and Render + Vercel runbook |

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), TypeScript (`strict: true`), Tailwind CSS, TanStack Query, React Hook Form + Zod, Vitest |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (async + `asyncpg`), Alembic, `pwdlib[argon2]`, PyJWT, `slowapi`, `tzdata` |
| Database | PostgreSQL 17 (`docker-compose.yml` `db` service) |

---

## Architecture & Data Integrity

1. **HttpOnly Cookie + Double-Submit CSRF Auth**:
   - Login/registration issues an `HttpOnly`, `SameSite=Lax` JWT cookie (`access_token`) and a readable `csrf_token` cookie.
   - Next.js proxies `/api/v1/*` to FastAPI (`next.config.ts` rewrites) so cookies remain first-party.
   - `CSRFMiddleware` enforces constant-time `X-CSRF-Token` header verification on all mutating (`POST`, `PATCH`, `DELETE`) requests.
   - `get_current_user` derives identity strictly from the verified cookie—never from client-supplied user IDs.
2. **Hard-Delete Cascade & Data Integrity**:
   - `time_logs.task_id` uses `ON DELETE CASCADE`.
   - `DELETE /api/v1/tasks/{task_id}` permanently deletes the task and all of its associated `time_logs` from PostgreSQL.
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
  - Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`.
  - Set `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `DATABASE_URL` (Managed PostgreSQL), `JWT_SECRET_KEY` (>= 32 chars), and `CORS_ORIGINS`.
- **Frontend (Vercel)**:
  - Root directory: `frontend` (`frontend/vercel.json` included).
  - Set `BACKEND_INTERNAL_URL` to your deployed Render/Railway backend URL and `NEXT_PUBLIC_APP_URL` to your Vercel URL.
