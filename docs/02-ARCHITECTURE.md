# 02 — System Architecture

## 1. High-Level System Topology

```mermaid
flowchart LR
    Browser["Browser (Next.js 16 Client)"] -->|"/api/v1/* (First-Party Proxy)"| NextServer["Next.js App Router (Vercel)"]
    NextServer -->|"Rewrite to BACKEND_INTERNAL_URL"| RenderProxy["Render TLS Reverse Proxy"]
    RenderProxy -->|"--proxy-headers"| FastAPI["FastAPI + Uvicorn"]
    FastAPI -->|"SQLAlchemy 2.x Async (asyncpg)"| Postgres[("PostgreSQL 17")]
    FastAPI -->|"5s Timeout HTTPS (Optional)"| LLM["Gemini / OpenAI API"]
    FastAPI -->|"asyncio.to_thread SMTP (Optional)"| SMTP["SMTP Server"]
```

---

## 2. Frontend & Backend Separation

- **Frontend (`frontend/`)**: Next.js 16 (App Router, Turbopack, strict TypeScript) handles UI rendering, Zod form validation, TanStack Query caching, and `/api/v1/*` proxy rewrites (`next.config.ts`).
- **Backend (`backend/`)**: FastAPI handles authentication, CSRF validation, rate limiting, business logic (`services/`), ORM persistence (`models/`), and PostgreSQL migrations (`alembic/`).
- **No Direct DB Access from Frontend**: The browser communicates exclusively with `/api/v1/*` JSON endpoints.

---

## 3. Authentication & Double-Submit CSRF Flow

1. On `/api/v1/auth/register` or `/api/v1/auth/login`, FastAPI sets two cookies via `set_auth_cookies` (`backend/app/api/deps.py`):
   - `access_token`: `HttpOnly`, signed HS256 JWT containing `sub` (`user_id`), `ver` (`user.token_version`), `iat`, `exp`.
   - `csrf_token`: readable cookie (`HttpOnly=False`) containing a 32-byte URL-safe random token.
2. Cookie attributes adapt to deployment: `samesite="none"` when `COOKIE_SECURE=true` (cross-origin Vercel → Render), or `samesite="lax"` when `COOKIE_SECURE=false` (local HTTP).
3. `CSRFMiddleware` (`backend/app/core/csrf.py`) skips safe methods (`GET`, `HEAD`, `OPTIONS`, `TRACE`) and public auth entry points (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`). On all other mutating requests (`POST`, `PATCH`, `DELETE`), it enforces constant-time equality (`secrets.compare_digest`) between the `csrf_token` cookie and `X-CSRF-Token` header.
4. `get_current_user` validates the JWT signature, expiration, and `user.token_version == token_version`. Changing or resetting a password increments `user.token_version`, revoking prior sessions immediately.

---

## 4. Server-Reconciled Zero-Drift Timer Architecture

1. `useActiveTimer` (`frontend/src/hooks/use-active-timer.ts`) fetches `GET /api/v1/time-logs/active` and computes `serverOffsetMs = Date.parse(server_now) - dataUpdatedAt`.
2. `useActiveTimer` holds **no** `1000ms` interval, preventing layout, sidebar, task-list, and chart re-renders.
3. A dedicated leaf component `<LiveElapsedClock />` (`frontend/src/components/live-elapsed-clock.tsx`) runs a local `1000ms` `setInterval` and computes `Math.max(0, Math.floor((Date.now() + serverOffsetMs - Date.parse(started_at)) / 1000))`.
4. On page reload or across tabs, `GET /api/v1/time-logs/active` restores the exact running session from PostgreSQL.
