# 05 — Data Flow Diagrams (DFD)

## 1. Level 0 — System Context DFD

```mermaid
flowchart LR
    User(["Authenticated / Guest User"]) <-->|"HTTPS / JSON + Cookies"| WebApp["ChronoTask Web App (Next.js + FastAPI)"]
    WebApp <-->|"SQL (asyncpg)"| DB[("PostgreSQL 17")]
    WebApp -->|"Optional 5s HTTPS (x-goog-api-key)"| AI["Gemini / OpenAI API"]
    WebApp -->|"Optional TLS SMTP (to_thread)"| Mail["SMTP Provider"]
```

---

## 2. Level 1 — Auth, CSRF & Session Revocation Flow

```mermaid
flowchart TD
    Req["Incoming Request"] --> Safe{"Safe Method or Exempt Auth Path?"}
    Safe -->|"No"| CSRF{"cookie csrf_token == X-CSRF-Token?"}
    CSRF -->|"No"| R403["403 Forbidden"]
    CSRF -->|"Yes"| JWT["Decode access_token Cookie"]
    Safe -->|"Yes"| Route["Auth / Public Route"]
    JWT -->|"Invalid / Missing"| R401["401 Unauthorized"]
    JWT -->|"Valid"| Ver{"payload.ver == user.token_version?"}
    Ver -->|"No"| R401
    Ver -->|"Yes"| Handler["Execute Scoped Route Handler"]
```

---

## 3. Level 1 — Natural-Language & AI Task Structuring Flow

```mermaid
flowchart TD
    Input["POST /api/v1/tasks/enhance { raw_input }"] --> Key{"GEMINI_API_KEY or OPENAI_API_KEY set?"}
    Key -->|"No"| NLP["heuristic_normalize_task(raw_input)"]
    Key -->|"Yes"| LLM["Call LLM (5.0s timeout, JSON mode)"]
    LLM -->|"Success & Valid Pydantic JSON"| OutAI["200 { title, description, enhanced_by_ai: true }"]
    LLM -->|"Timeout / HTTP / Parse Error"| NLP
    NLP --> OutNLP["200 { title, description, enhanced_by_ai: false }"]
```

---

## 4. Level 1 — Transactional Timer Start & Midnight-Splitting Summary Flow

```mermaid
flowchart TD
    Start["POST /tasks/{id}/timer/start"] --> Lock["SELECT users.id WHERE id = user_id FOR UPDATE"]
    Lock --> Own{"Task exists for user_id?"}
    Own -->|"No"| E404["404 Not Found"]
    Own -->|"Yes"| Active{"Active TimeLog exists?"}
    Active -->|"Same Task"| E200["200 Existing Active Log (Idempotent)"]
    Active -->|"Other Task & !switch"| E409["409 Conflict"]
    Active -->|"Other Task & switch=true"| Close["Close old log, insert new TimeLog"]
    Active -->|"None"| Insert["Transition pending->in_progress & insert TimeLog"]

    Summary["GET /summaries/daily?date=D"] --> Bounds["Convert local date D in ZoneInfo(tz) -> [day_start_utc, day_end_utc)"]
    Bounds --> Clamp["Clamp each overlapping TimeLog to [day_start_utc, day_end_utc)"]
    Clamp --> Agg["Aggregate total_tracked_seconds, per_task_breakdown, recent_activity"]
```
