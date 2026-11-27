# Project Status

## Completed Phases (Priorities 1–4)

1. **Architecture & Plan Approval**: Reconciled `AGENTS.md`, `PROJECTS_RULES.md`, and `docker-compose.yml` into `implementation_plan.md`.
2. **Project Scaffolding & Local Environment**:
   - Created `.gitignore`, `.env.example`, and local `.env` (gitignored, mapped to Docker Postgres on port `5433` to avoid host port `5432` collision).
   - Scaffolded `backend/` (Python 3.12+ / FastAPI / SQLAlchemy 2.x async / Alembic / Pydantic v2 / `pwdlib[argon2]` / PyJWT / `tzdata`).
   - Scaffolded `frontend/` (Next.js 16 App Router, strict TypeScript, Tailwind CSS, TanStack Query, React Hook Form, Zod, `/api/v1/*` proxy rewrite).
3. **Database Schema & Migrations**:
   - Created `User`, `Task` (`pending`/`in_progress`/`completed`, soft-delete `deleted_at`, `raw_input`), and `TimeLog` (`ON DELETE RESTRICT` on `task_id`) ORM models.
   - Applied Alembic migration `0001_initial_schema` with `citext` extension, `chk_time_logs_ended_after_started`, and partial unique index `uq_time_logs_one_active_per_user`.
4. **Authentication, Timezone & CSRF Security (`/api/v1/auth` & `/api/v1/users/me`)**:
   - Implemented `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, and `PATCH /api/v1/users/me`.
   - Enforced Argon2id password hashing, `HttpOnly` JWT session cookies (`SameSite=Lax`, `Secure` via env), `get_current_user` dependency, and `CSRFMiddleware` double-submit `X-CSRF-Token` validation on mutating requests.

## Verified Checks

- `alembic upgrade head`: applied `0001_initial_schema` cleanly.
- `ruff check .`: passed (0 errors).
- `mypy app tests`: passed (28 source files, 0 issues).
- `pytest -v` (isolated `task_tracker_test` DB): 11/11 passed (auth, duplicate email `409`, invalid timezone `422`, invalid login `401`, Argon2id non-leakage, CSRF `403`, `/me` & timezone update, plus DB constraint tests).
- Frontend `npx next typegen`, `npx tsc --noEmit`, `npm run build`: passed.

## Next Phase

- **Priority 5**: Task CRUD (`/api/v1/tasks`) with soft-delete, search/filter/sort/pagination, ownership checks, and optional AI enhancement with deterministic heuristic fallback.
