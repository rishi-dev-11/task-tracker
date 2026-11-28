# 03 — Technology Stack & Architecture Decision Records

## 1. Stack Inventory

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend Framework** | Next.js 16.4.6 (App Router, Turbopack) | Routing, SSR metadata/SEO, `/api/v1/*` proxy rewrites |
| **Language** | TypeScript (`strict: true`) | Compile-time type safety across API contracts & components |
| **Styling & Motion** | Tailwind CSS v4, `motion/react`, `lucide-react`, `sonner` | Layered obsidian UI (`#090A0D` / `#111318`), compositor animations, toasts |
| **State & Forms** | TanStack Query v5, React Hook Form + Zod | Server state caching/invalidation, schema-validated forms |
| **Frontend Testing** | Vitest + Testing Library | Component, Zod validation, and timer math unit tests |
| **Backend Framework** | FastAPI + Uvicorn (`--proxy-headers`) | Async REST API, OpenAPI schema, dependency injection |
| **ORM & Migrations** | SQLAlchemy 2.x (async + `asyncpg`) + Alembic | Typed async queries, transactional locking, schema migrations |
| **Database** | PostgreSQL 17 (`citext` extension) | ACID transactions, partial unique indexes, `ON DELETE CASCADE` |
| **Auth & Security** | `pwdlib[argon2]`, PyJWT, `slowapi` (`memory://`) | Argon2id password hashing, HS256 JWTs, per-IP rate limiting |
| **Backend Quality** | `pytest`, `pytest-asyncio`, `ruff`, `mypy --strict` | Integration tests, linting, strict static type checking |

---

## 2. Key Architecture Decision Records (ADRs)

### ADR-1: `HttpOnly` JWT Cookies + Double-Submit CSRF over `localStorage` Bearer Tokens
- **Decision**: Store JWTs in `HttpOnly` cookies rather than `localStorage`, paired with `CSRFMiddleware`.
- **Rationale**: Prevents XSS scripts from reading session tokens while protecting against CSRF on state-changing routes.

### ADR-2: Hard-Delete (`ON DELETE CASCADE`) for Tasks and Time Logs
- **Decision**: `DELETE /api/v1/tasks/{task_id}` permanently deletes the task and cascades to `time_logs` via `ForeignKey("tasks.id", ondelete="CASCADE")`.
- **Rationale**: Eliminates ghost/archived rows in Daily Summary and Time-Log History and keeps user reports 100% consistent with active tasks.

### ADR-3: `slowapi` with `memory://` Storage (No Redis Dependency)
- **Decision**: Use `slowapi` backed by `memory://` storage (`backend/app/core/rate_limit.py`).
- **Rationale**: Protects auth and AI endpoints from brute-force and quota-drain attacks without introducing an external Redis broker for single-instance Render deployments.

### ADR-4: Dual-Tier Task Enhancement (LLM + Local NLP Fallback)
- **Decision**: Call Gemini (`x-goog-api-key` header) or OpenAI with a `5.0s` timeout and fall back to `heuristic_normalize_task` on timeout, error, or missing key.
- **Rationale**: Guarantees `POST /api/v1/tasks/enhance` never blocks or fails task creation (`HTTP 200` always).
