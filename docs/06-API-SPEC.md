# 06 — REST API Reference (`/api/v1`)

All protected endpoints require a valid `HttpOnly` `access_token` cookie (`401` if missing, expired, or `token_version` mismatch). All mutating requests (`POST`, `PATCH`, `DELETE`) except `/auth/login`, `/auth/register`, `/auth/forgot-password`, and `/auth/reset-password` require matching `csrf_token` cookie and `X-CSRF-Token` header (`403` otherwise).

---

## 1. Health

| Method | Path | Auth / CSRF | Rate Limit | Responses |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | None | None | `200 {"status":"ok"}`, `503 {"detail":"Database unavailable."}` |

---

## 2. Authentication & User Preferences

| Method | Path | Auth / CSRF | Rate Limit | Request / Response | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | `5/minute` | `{ email, password, timezone }` → `UserOut` + sets cookies | `201`, `409`, `422`, `429` |
| `POST` | `/api/v1/auth/login` | Public | `10/minute` | `{ email, password }` → `UserOut` + sets cookies | `200`, `401`, `422`, `429` |
| `POST` | `/api/v1/auth/logout` | Cookie + CSRF | None | Clears `access_token` & `csrf_token` cookies | `204`, `401`, `403` |
| `GET` | `/api/v1/auth/me` | Cookie | None | Returns `UserOut` | `200`, `401` |
| `POST` | `/api/v1/auth/change-password` | Cookie + CSRF | None | `{ current_password, new_password }` → increments `token_version` & rotates cookies | `204`, `400`, `401`, `403`, `422` |
| `POST` | `/api/v1/auth/forgot-password` | Public | `5/15minutes` | `{ email }` → `{ message, dev_reset_code }` (`dev_reset_code` is `null` in `production`) | `200`, `422`, `429` |
| `POST` | `/api/v1/auth/reset-password` | Public | `5/15minutes` | `{ email, token, new_password }` → increments `token_version` | `200`, `400`, `422`, `429` |
| `PATCH` | `/api/v1/users/me` | Cookie + CSRF | None | `{ timezone?, daily_focus_target_minutes?, auto_complete_on_stop?, idle_reminder_enabled? }` → `UserOut` | `200`, `401`, `403`, `422` |

---

## 3. Tasks & AI Structuring

| Method | Path | Auth / CSRF | Rate Limit | Query / Payload | Status Codes |
|---|---|---|---|---|---|
| `POST` | `/api/v1/tasks` | Cookie + CSRF | None | `{ title?, description?, raw_input?, status? }` → `TaskOut` | `201`, `401`, `403`, `422` |
| `GET` | `/api/v1/tasks` | Cookie | None | `?status=&search=&sort_by=(created_at\|updated_at\|status\|title\|total_tracked_seconds)&order=(asc\|desc)&limit=&offset=` → `TaskListResponse` | `200`, `401`, `422` |
| `POST` | `/api/v1/tasks/enhance` | Cookie + CSRF | `20/minute` | `{ raw_input }` → `{ title, description, raw_input, enhanced_by_ai }` | `200`, `401`, `403`, `422`, `429` |
| `GET` | `/api/v1/tasks/{task_id}` | Cookie | None | → `TaskOut` | `200`, `401`, `404` |
| `PATCH` | `/api/v1/tasks/{task_id}` | Cookie + CSRF | None | `{ title?, description?, status? }` → `TaskOut` | `200`, `401`, `403`, `404`, `422` |
| `DELETE` | `/api/v1/tasks/{task_id}` | Cookie + CSRF | None | Permanently deletes task + cascades `time_logs` | `204`, `401`, `403`, `404` |

---

## 4. Time Logs & Daily Summaries

| Method | Path | Auth / CSRF | Query / Payload | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/tasks/{task_id}/timer/start` | Cookie + CSRF | `?switch=false` → `TimeLogOut` (`201` new, `200` idempotent) | `200`, `201`, `401`, `403`, `404`, `409` |
| `POST` | `/api/v1/tasks/{task_id}/timer/stop` | Cookie + CSRF | Optional `{ mark_completed: bool }` → `TimeLogOut` | `200`, `401`, `403`, `404`, `409` |
| `GET` | `/api/v1/time-logs/active` | Cookie | → `ActiveTimerOut \| null` (includes `server_now`) | `200`, `401` |
| `POST` | `/api/v1/time-logs/active/stop` | Cookie + CSRF | Optional `{ mark_completed: bool }` → `TimeLogOut` | `200`, `401`, `403`, `409` |
| `GET` | `/api/v1/time-logs` | Cookie | `?task_id=&from_date=&to_date=&search=&sort_by=(started_at\|duration)&order=(asc\|desc)&limit=&offset=` → `TimeLogListResponse` (includes `total_duration_seconds`) | `200`, `400`, `401`, `422` |
| `GET` | `/api/v1/time-logs/export` | Cookie | `?from_date=&to_date=` → `text/csv` attachment | `200`, `400`, `401` |
| `GET` | `/api/v1/summaries/daily` | Cookie | `?date=YYYY-MM-DD` → `DailySummaryOut` | `200`, `401`, `422` |
