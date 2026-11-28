# 01 — Product Requirements Document (PRD)

## 1. Problem Statement

Knowledge workers and engineers often split their workflow across disconnected to-do lists, manual timers, and spreadsheets. When timers run on client-side clocks, page reloads or device sleep cause drift or lost sessions; when reporting ignores the user's local IANA timezone, late-night work sessions get misattributed across UTC day boundaries.

**ChronoTask** unifies natural-language task capture, server-reconciled time tracking, and timezone-aware daily productivity summaries inside a single user-isolated workspace.

---

## 2. Target Users & Core Journeys

| Journey | Goal | Outcome |
|---|---|---|
| **Onboarding & Auth** | Register or sign in with browser timezone auto-detection | `HttpOnly` JWT + CSRF cookies issued; timezone saved to `users.timezone`. |
| **Password Recovery** | Reset forgotten password securely | 6-digit single-use SHA-256 hashed code (15-min expiry); revokes old JWTs via `token_version`. |
| **Quick Task Capture** | Type rough notes (e.g., `"follow up with designer"`) | `raw_input` preserved; optional AI Enhance structures Title & Checklist (Gemini/OpenAI or local NLP fallback). |
| **Focused Time Tracking** | Start/stop timer on any task | Single active timer enforced per user; `pending` auto-transitions to `in_progress`; live `HH:MM:SS` bar persists across reloads. |
| **Daily & 7-Day Review** | Inspect local-day productivity | Midnight-crossing sessions split at local midnight in `ZoneInfo(user.timezone)`; interactive 7-day pill-track chart. |
| **Time-Log Audit & Export** | Search, filter, sort, and export session history | Filter by task, date presets, or search; export timezone-formatted CSV (`GET /api/v1/time-logs/export`). |

---

## 3. Functional Requirements

1. **Authentication & Workspace Preferences**
   - `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
   - `POST /api/v1/auth/change-password`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`
   - `PATCH /api/v1/users/me` supporting `timezone` (validated IANA `ZoneInfo`), `daily_focus_target_minutes` (`15–960`), `auto_complete_on_stop`, and `idle_reminder_enabled`.
2. **Task CRUD & AI Structuring**
   - `POST /api/v1/tasks`, `GET /api/v1/tasks` (filter by `status`, `search`, `sort_by` in `{created_at, updated_at, status, title, total_tracked_seconds}`, `order`, `limit`, `offset`), `GET/PATCH/DELETE /api/v1/tasks/{task_id}`.
   - Permanent hard-deletion (`DELETE /api/v1/tasks/{task_id}`) with `ON DELETE CASCADE` removing associated `time_logs`.
   - `POST /api/v1/tasks/enhance` with 5-second LLM timeout and deterministic local NLP fallback (`enhanced_by_ai: false`).
3. **Time Tracking & Daily Summaries**
   - `POST /api/v1/tasks/{task_id}/timer/start` (idempotent `200` on same task, `409` if another timer is running unless `?switch=true`).
   - `POST /api/v1/tasks/{task_id}/timer/stop` and `POST /api/v1/time-logs/active/stop` (optional `{ "mark_completed": true }`).
   - `GET /api/v1/time-logs/active` returning `started_at` and `server_now` for zero-drift clock reconciliation.
   - `GET /api/v1/time-logs` (filter by `task_id`, `from_date`, `to_date`, `search`, `sort_by`, `order`) and `GET /api/v1/time-logs/export`.
   - `GET /api/v1/summaries/daily?date=YYYY-MM-DD` computing local-day totals, per-task breakdown, task counts, and recent activity.

---

## 4. Non-Functional Requirements & Acceptance Criteria

- **Strict Multi-Tenant Isolation**: All queries scope by `user_id` derived from the verified `HttpOnly` JWT cookie; cross-user resource IDs return `404`.
- **Zero-Drift Timer Accuracy**: Elapsed seconds are computed from `server_now` offset + `started_at` inside an isolated leaf component (`<LiveElapsedClock />`) with zero parent re-renders.
- **Resilience**: AI provider timeouts or missing keys never fail task capture (`200` fallback); DB outages return clean `503` on `/api/v1/health`.
- **Rate Limiting & Edge Hardening**: `slowapi` (`memory://`) rate limits on auth and AI endpoints; security headers (`nosniff`, `DENY`, `no-store`, HSTS) on all API responses.
