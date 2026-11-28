# 04 — Entity-Relationship Diagram & Database Schema

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ TASKS : "owns (ON DELETE CASCADE)"
    USERS ||--o{ TIME_LOGS : "owns (ON DELETE CASCADE)"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "owns (ON DELETE CASCADE)"
    TASKS ||--o{ TIME_LOGS : "tracked_by (ON DELETE CASCADE)"

    USERS {
        uuid id PK
        citext email UK
        text password_hash
        varchar(64) timezone
        integer daily_focus_target_minutes
        boolean auto_complete_on_stop
        boolean idle_reminder_enabled
        integer token_version
        timestamptz created_at
        timestamptz updated_at
    }

    TASKS {
        uuid id PK
        uuid user_id FK
        varchar(255) title
        text description
        text raw_input
        task_status status
        timestamptz created_at
        timestamptz updated_at
    }

    TIME_LOGS {
        uuid id PK
        uuid user_id FK
        uuid task_id FK
        timestamptz started_at
        timestamptz ended_at
        timestamptz created_at
        timestamptz updated_at
    }

    PASSWORD_RESET_TOKENS {
        uuid id PK
        uuid user_id FK
        varchar(64) token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 2. Constraints & Indexes

| Table | Constraint / Index | Definition / Purpose |
|---|---|---|
| `users` | `email` (`CITEXT`, `UNIQUE`) | Case-insensitive email uniqueness enforced at DB level |
| `users` | `token_version` (`INTEGER`, default `1`) | Invalidates older JWTs on password change or reset |
| `tasks` | `ix_tasks_user_active_status` | Composite index on `(user_id, status)` for filtered task queries |
| `time_logs` | `chk_time_logs_ended_after_started` | `CHECK (ended_at IS NULL OR ended_at > started_at)` |
| `time_logs` | `uq_time_logs_one_active_per_user` | `UNIQUE INDEX ON time_logs (user_id) WHERE ended_at IS NULL` |
| `time_logs` | `ix_time_logs_user_started_at` | Composite index on `(user_id, started_at DESC)` for history/summaries |
| `time_logs` | `ix_time_logs_user_task` | Composite index on `(user_id, task_id)` for per-task aggregations |
| `time_logs` | `time_logs_task_id_fkey` | `FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE` |

---

## 3. Alembic Migration History

1. `0001_initial_schema`: Creates `citext` extension, `task_status` enum, `users`, `tasks`, `time_logs`, partial unique index, and check constraint.
2. `0002_user_preferences`: Adds `daily_focus_target_minutes`, `auto_complete_on_stop`, and `idle_reminder_enabled` to `users`.
3. `0003_password_reset_tokens`: Creates `password_reset_tokens` table with `user_id` FK (`ON DELETE CASCADE`).
4. `350a5bf164e4_cascade_delete_task_time_logs`: Purges prior soft-deleted tasks/logs, drops `tasks.deleted_at`, and updates `time_logs_task_id_fkey` to `ON DELETE CASCADE`.
5. `eb3ace9f30bd_add_token_version_and_user_task_index`: Adds `users.token_version` and `ix_time_logs_user_task`.
