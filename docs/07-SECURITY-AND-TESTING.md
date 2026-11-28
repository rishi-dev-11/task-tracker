# 07 — Security Hardening, Testing & Deployment Runbook

## 1. Security Hardening Matrix

| Control | Implementation | Location |
|---|---|---|
| **IDOR / BOLA Prevention** | Every `SELECT`, `PATCH`, `DELETE`, and timer query filters by `user_id = current_user.id`; unauthorized IDs return `404`. | `backend/app/services/*` |
| **Password Hashing** | Argon2id via `pwdlib[argon2]`. | `backend/app/core/security.py` |
| **Session Revocation** | `User.token_version` embedded as JWT `"ver"` claim; incremented on password change/reset and checked in `get_current_user`. | `backend/app/api/deps.py` |
| **Cross-Origin Cookies** | `HttpOnly` JWT + readable `csrf_token`; `samesite="none"` when `COOKIE_SECURE=true`, `"lax"` when `false`. | `backend/app/api/deps.py` |
| **Double-Submit CSRF** | Constant-time `secrets.compare_digest` on `POST`/`PATCH`/`DELETE` (exempting public auth routes). | `backend/app/core/csrf.py` |
| **Password Reset Hardening** | 6-digit SHA-256 hashed tokens, 15-min expiry, `.with_for_update()` row lock, async `asyncio.to_thread` SMTP, `dev_reset_code` disabled in `production`. | `backend/app/services/auth_service.py` |
| **Rate Limiting** | `slowapi` (`memory://`) on `/register` (`5/m`), `/login` (`10/m`), `/forgot-password` (`5/15m`), `/reset-password` (`5/15m`), `/tasks/enhance` (`20/m`). | `backend/app/core/rate_limit.py` |
| **Security Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store` on `/api/v1/*`, HSTS when `COOKIE_SECURE=true`. | `backend/app/main.py` |
| **Production Fail-Fast** | `Settings` rejects `ENVIRONMENT=production` if `JWT_SECRET_KEY < 32` chars, `COOKIE_SECURE=false`, or dev DB credentials are present. | `backend/app/core/config.py` |

---

## 2. Test Coverage Summary

- **Backend (`pytest -v` — 26 tests)**:
  - `tests/test_auth.py`: Registration, duplicate email `409`, invalid timezone `422`, login `401`, `/auth/me`, CSRF `403`, `change-password` + `token_version` revocation, `forgot-password`/`reset-password`, production `dev_reset_code` suppression, `429` rate limiting, `/health` `503`.
  - `tests/test_db_constraints.py`: `CITEXT` uniqueness, partial unique index (`uq_time_logs_one_active_per_user`), `CHECK (ended_at > started_at)`, `ON DELETE CASCADE` on `time_logs.task_id`, security helpers.
  - `tests/test_e2e_security.py`: Multi-user end-to-end isolation.
  - `tests/test_tasks.py`: CRUD, status transitions, search/filter/sort (`title`, `total_tracked_seconds`), hard-delete cascade, AI enhance fallback & mocked LLM.
  - `tests/test_time_logs_and_summaries.py`: Timer start/stop/switch/conflict, midnight-crossing & timezone summaries, time-log search/sort/total duration, CSV export.
- **Frontend (`vitest run` — 5 tests)**:
  - Zod login validation, browser timezone auto-detection, server-reconciled elapsed seconds math, `AppShell` active-timer reconciliation, task creation with `X-CSRF-Token`.

---

## 3. Production Deployment Runbook (Render + Vercel)

### Backend (Render — `render.yaml`)
1. Provision a PostgreSQL 17 database on Render (`task-tracker-db`).
2. Create a Web Service (`rootDir: backend`) with build command `pip install --upgrade pip && pip install .` and start command:
   ```bash
   alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'
   ```
3. Set environment variables: `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `DATABASE_URL` (asyncpg URI), `JWT_SECRET_KEY` (>= 32 chars), `CORS_ORIGINS` (your Vercel URL), and optional `GEMINI_API_KEY` / `SMTP_*`.
4. Health check path: `/api/v1/health`.

### Frontend (Vercel — `frontend/vercel.json`)
1. Import repository with Root Directory `frontend`.
2. Set `BACKEND_INTERNAL_URL` to your Render service URL (for `/api/v1/*` rewrites) and `NEXT_PUBLIC_APP_URL` to your Vercel production URL (for canonical metadata, `robots.txt`, and `sitemap.xml`).
3. Deploy and verify `/login`, `/register`, `/privacy`, `/robots.txt`, and `/sitemap.xml`.
