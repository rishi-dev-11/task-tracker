# ChronoTask — Task & Time Tracking Application

A full-stack, security-first task management and server-reconciled time-tracking application built with **FastAPI**, **PostgreSQL 17**, **SQLAlchemy 2.x**, **Alembic**, and **Next.js (App Router)**.

---

## Live Deployment

- **Live Web Application:** [https://task-tracker-liard-two.vercel.app](https://task-tracker-liard-two.vercel.app)
- **Backend API Health Check:** [https://task-tracker-klbs.onrender.com/api/v1/health](https://task-tracker-klbs.onrender.com/api/v1/health)
- **Reviewer Access:** Click **Create one** on the sign-in screen (`/register`) to register a new workspace account immediately.

---

---

## Table of Contents

- [Overview & Core Features](#overview--core-features)
- [System & Data Architecture](#system--data-architecture)
- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [API Endpoints (`/api/v1`)](#api-endpoints-apiv1)
- [Local Development Setup](#local-development-setup)
- [Testing & Quality Checks](#testing--quality-checks)
- [Deployment Guide](#deployment-guide)
- [Future Roadmap](#future-roadmap)

---

## Overview & Core Features

- **Workspace & Task Management (`/tasks`, `/tasks/[id]`):** Create, search, filter by status (`Pending`, `In Progress`, `Completed`), sort (`Newest`, `Most Tracked`, `Title A–Z`, `Status`), paginate, edit, and permanently delete tasks. Starting a timer on a `Pending` task automatically transitions it to `In Progress`, and stopping a timer supports one-click completion.
- **Smart Task Structuring (`POST /api/v1/tasks/enhance`):** Preserves raw natural-language notes (`raw_input`) verbatim and structures them into concise imperative titles and actionable descriptions using Gemini or OpenAI (with a 5-second timeout), backed by a deterministic local NLP engine when offline or when no API key is configured.
- **Zero-Drift Session Timers:** Server-authoritative start/stop tracking reconciled against `server_now` timestamps so active timers persist across page reloads, browser tabs, and clock skew. Enforces at most one active timer per user with idempotent same-task starts, `409 Conflict` protection, and optional `?switch=true` handoff.
- **Timezone-Aware Productivity Analytics (`/dashboard`):** Daily KPI cards, configurable Daily Focus Target progress bar, interactive 7-day productivity pill-track chart, per-task time breakdown, and recent activity feed—all calculated by converting the user's IANA timezone calendar day to UTC and clamping midnight-crossing sessions.
- **Time-Log History & CSV Export (`/time-logs`):** Filterable and sortable session history by task, quick date presets (`Today`, `Last 7 Days`, `This Month`, `All Time`), custom date ranges, task-title search, and duration/date ordering, paired with live session totals and timezone-formatted CSV export (`GET /api/v1/time-logs/export`).
- **Account Security & Preferences (`/login`, `/register`, `/settings`, `/privacy`):** `HttpOnly` JWT cookie authentication with double-submit CSRF protection, Argon2id password hashing, 2-step email/code password reset with session revocation (`token_version`), per-IP rate limiting, auto-detected IANA timezone on signup, and configurable daily focus targets and timer behaviors.

---

## System & Data Architecture

### Request & Auth Flow
- **First-Party API Proxy:** Next.js rewrites `/api/v1/*` to `BACKEND_INTERNAL_URL` (`frontend/next.config.ts`) so authentication cookies remain first-party in local and proxied deployments.
- **Authentication & CSRF:** Sign-in and registration issue an `HttpOnly` signed HS256 JWT (`access_token`) and a readable `csrf_token` cookie (`SameSite=Lax` in local HTTP, `SameSite=None; Secure` in HTTPS production). `CSRFMiddleware` enforces constant-time `X-CSRF-Token` header verification on all state-changing routes (`POST`, `PATCH`, `DELETE`).
- **Session Revocation:** Every JWT embeds the user's `token_version` claim (`ver`). Changing or resetting a password increments `users.token_version`, immediately invalidating prior sessions.

### Database & Concurrency Invariants
- **Relational Schema (`PostgreSQL 17`):** `users`, `tasks`, `time_logs`, and `password_reset_tokens`.
- **Cascade Integrity:** Deleting a user or task cascades via `ON DELETE CASCADE` foreign keys so orphaned records never remain.
- **Timer Constraints:**
  - `chk_time_logs_ended_after_started`: `CHECK (ended_at IS NULL OR ended_at > started_at)`.
  - `uq_time_logs_one_active_per_user`: Partial unique index `ON time_logs (user_id) WHERE ended_at IS NULL`.
  - Transactional row-level locking (`SELECT ... FOR UPDATE`) serializes concurrent timer start/stop and password-reset redemption requests.

---

## Project Structure

```text
task-tracker/
├── backend/
│   ├── alembic/                  # Alembic migrations & env configuration
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py           # Cookie helpers & get_current_user dependency
│   │   │   └── v1/               # auth, users, tasks, time_logs, summaries, health
│   │   ├── core/                 # config, security (Argon2id/JWT/CSRF), csrf, rate_limit
│   │   ├── db/                   # asyncpg engine/session, Base, CITEXT type
│   │   ├── models/               # User, Task, TimeLog, PasswordResetToken
│   │   ├── schemas/              # Pydantic v2 request/response contracts
│   │   ├── services/             # Business logic (auth, task, time_log, summary, ai)
│   │   └── main.py               # FastAPI app factory, CORS, CSRF, security headers
│   ├── scripts/seed_demo.py      # Optional manual demo data seeder
│   ├── tests/                    # Pytest integration, constraint, and security tests
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (app)/            # Protected workspace: dashboard, tasks, time-logs, settings
│   │   │   ├── (auth)/           # Public auth routes: login, register
│   │   │   ├── privacy/          # Privacy policy page
│   │   │   ├── layout.tsx        # Root metadata, fonts, Toaster, Providers
│   │   │   ├── not-found.tsx     # Custom 404 page
│   │   │   ├── opengraph-image.tsx
│   │   │   ├── robots.ts
│   │   │   └── sitemap.ts
│   │   ├── components/           # AppShell, LiveElapsedClock, TaskFormModal, UI primitives
│   │   ├── hooks/                # useActiveTimer, useAuth
│   │   ├── lib/                  # Typed apiFetch client (CSRF + 401 handling), utils
│   │   ├── types/                # TypeScript API interfaces
│   │   └── __tests__/            # Vitest unit & component tests
│   ├── next.config.ts
│   ├── package.json
│   └── vercel.json
├── docker-compose.yml            # Local PostgreSQL 17 service
├── render.yaml                   # Render Web Service + PostgreSQL blueprint
└── .env.example                  # Environment variable template
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Turbopack), React, TypeScript (`strict`), Tailwind CSS v4, shadcn/ui, TanStack Query, React Hook Form, Zod, `motion/react`, `sonner`, Vitest |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (Async + `asyncpg`), Alembic, Argon2id (`pwdlib`), PyJWT, `slowapi`, `httpx`, `tzdata` |
| **Database** | PostgreSQL 17 (`citext` extension, partial unique indexes, `ON DELETE CASCADE`) |
| **Quality & CI** | `ruff`, `mypy --strict`, `pytest`, `eslint`, `tsc --noEmit`, Vitest |
| **Deployment** | Docker Compose (local), Neon (PostgreSQL), Render (Backend API), Vercel (Frontend Web) |

---

## API Endpoints (`/api/v1`)

| Group | Method & Path | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Verifies API and PostgreSQL connectivity (`SELECT 1`; `503` if unavailable) |
| **Auth** | `POST /api/v1/auth/register` | Creates account, sets `HttpOnly` JWT & CSRF cookies (`5/minute` rate limit) |
| **Auth** | `POST /api/v1/auth/login` | Authenticates user and issues session cookies (`10/minute` rate limit) |
| **Auth** | `POST /api/v1/auth/logout` | Clears session and CSRF cookies (CSRF-protected) |
| **Auth** | `GET /api/v1/auth/me` | Returns current authenticated user profile and preferences |
| **Auth** | `POST /api/v1/auth/change-password` | Verifies current password, increments `token_version`, rotates cookies |
| **Auth** | `POST /api/v1/auth/forgot-password` | Generates 15-minute single-use 6-digit reset code (`5/15minutes` rate limit) |
| **Auth** | `POST /api/v1/auth/reset-password` | Verifies reset code atomically, updates password, revokes prior JWTs (`5/15minutes`) |
| **Users** | `PATCH /api/v1/users/me` | Updates IANA timezone, focus target, auto-complete, and reminder preferences |
| **Tasks** | `POST /api/v1/tasks` | Creates a task from `title` and/or `raw_input` |
| **Tasks** | `GET /api/v1/tasks` | Lists user tasks with `status`, `search`, `sort_by`, `order`, `limit`, `offset` |
| **Tasks** | `POST /api/v1/tasks/enhance` | Structures rough notes via LLM or local NLP fallback (`20/minute` rate limit) |
| **Tasks** | `GET / PATCH / DELETE /api/v1/tasks/{task_id}` | Reads, updates, or permanently cascade-deletes a task and its time logs |
| **Timers** | `POST /api/v1/tasks/{task_id}/timer/start` | Starts timer (idempotent `200` on same task, `409` conflict or `?switch=true`) |
| **Timers** | `POST /api/v1/tasks/{task_id}/timer/stop` | Stops active timer on task (supports `{ "mark_completed": true }`) |
| **Time Logs** | `GET /api/v1/time-logs/active` | Returns active timer with `started_at` and `server_now` |
| **Time Logs** | `POST /api/v1/time-logs/active/stop` | Stops whichever timer is currently running |
| **Time Logs** | `GET /api/v1/time-logs` | Paginated session history with `task_id`, `from_date`, `to_date`, `search`, `sort_by`, `order` |
| **Time Logs** | `GET /api/v1/time-logs/export` | Exports time logs as a timezone-formatted CSV attachment |
| **Summaries** | `GET /api/v1/summaries/daily` | Returns timezone-aware daily totals, task counts, breakdown, and recent activity |

---

## Local Development Setup

### Prerequisites
- **Node.js 20+** and **npm**
- **Python 3.12+**
- **Docker & Docker Compose**

### 1. Environment Configuration
Copy `.env.example` to `.env` at the repository root and configure your values:

```bash
cp .env.example .env
```

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Docker PostgreSQL container settings | `task_tracker`, `5432` (or `5433`) |
| `DATABASE_URL` | Async PostgreSQL connection URI | `postgresql+asyncpg://task_tracker_user:password@localhost:5432/task_tracker` |
| `TEST_DATABASE_URL` | Isolated PostgreSQL URI for `pytest` | `postgresql+asyncpg://task_tracker_user:password@localhost:5432/task_tracker_test` |
| `JWT_SECRET_KEY` | Signing secret for JWTs (minimum 32 chars in production) | Random 32+ byte string |
| `COOKIE_SECURE` | Sets `Secure` and `SameSite=None` on cookies when `true` | `false` (local HTTP) / `true` (HTTPS) |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:3000` |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `AI_API_KEY` | Optional LLM key for `/tasks/enhance` (local NLP runs if unset) | `""` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | Optional SMTP config for password-reset emails | `""` |
| `BACKEND_INTERNAL_URL` | Target backend URL for Next.js `/api/v1/*` rewrites | `http://localhost:8000` |
| `NEXT_PUBLIC_APP_URL` | Canonical frontend URL for metadata, `robots.txt`, and `sitemap.xml` | `http://localhost:3000` |

### 2. Start PostgreSQL & Run Migrations

```bash
docker compose up -d db --wait

cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux:        source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
```

### 3. Start Backend & Frontend

```bash
# Terminal 1 — FastAPI Backend (http://localhost:8000)
cd backend
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js Frontend (http://localhost:3000)
cd frontend
npm install
npm run dev
```

### 4. Seed Demo Account (Optional)
Populate `demo@example.com` / `DemoPass123!` with sample tasks and multi-day time logs:

```bash
cd backend
python -m scripts.seed_demo
```

---

## Testing & Quality Checks

```bash
# Backend (from backend/)
ruff check .
mypy app tests scripts
pytest -v

# Frontend (from frontend/)
npm test
npm run lint
npm run typecheck
npm run build
```

---

## Deployment Guide

1. **Database (Neon):**
   - Create a PostgreSQL 17 project on Neon and copy the connection string using the `postgresql+asyncpg://...?ssl=require` scheme.
2. **Backend (Render):**
   - Deploy a Web Service with Root Directory `backend`, build command `pip install .`, and start command:
     ```bash
     alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'
     ```
   - Configure `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `DATABASE_URL`, `JWT_SECRET_KEY` (>= 32 chars), `CORS_ORIGINS`, and optional `GEMINI_API_KEY` / `SMTP_*`.
   - Set Health Check Path to `/api/v1/health`.
3. **Frontend (Vercel):**
   - Import the repository with Root Directory `frontend`.
   - Set `BACKEND_INTERNAL_URL` (your Render backend URL) and `NEXT_PUBLIC_APP_URL` (your Vercel URL), deploy, and update `CORS_ORIGINS` on Render to match the live Vercel origin.

---

## Future Roadmap

- **Recurring Tasks & Templates:** Scheduled daily and weekly routines with automatic task creation.
- **Pomodoro & Focus Intervals:** Configurable work/break timer presets with audio alerts and streak tracking.
- **Project Tags & Categories:** Multi-tag grouping and project-level time allocation analytics.
- **Calendar Integration:** Two-way sync with Google Calendar to compare planned blocks against tracked sessions.
- **Team Workspaces:** Shared project boards, role-based access, and team utilization exports.
