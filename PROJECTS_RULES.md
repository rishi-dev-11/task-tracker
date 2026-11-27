# PROJECTS_RULES.md

# Task and Time Tracking App — Project Rules

## 1. Product Goal

Build a secure, responsive Task and Time Tracking application. Users must be able to manage their own tasks, track time through persistent start/stop sessions, and review daily productivity summaries.

The application must be genuinely functional end to end. A polished interface is not a substitute for correct backend behavior, persistence, authorization, or tests.

## 2. Agreed Technology Direction

Use this stack unless a documented technical reason requires a change:

### Frontend
- Next.js with App Router
- TypeScript with strict mode
- Tailwind CSS
- shadcn/ui for accessible UI primitives
- TanStack Query for server-state and API caching
- React Hook Form and Zod for forms and client-side validation

### Backend
- Python
- FastAPI
- Pydantic
- SQLAlchemy 2.x
- Alembic
- REST API

### Data and infrastructure
- PostgreSQL
- Docker and Docker Compose for local development
- Environment-based configuration
- Vercel for frontend deployment
- Render or a comparable host for backend deployment
- Managed PostgreSQL for production

Do not add Redis, Celery, microservices, GraphQL, or other infrastructure unless a demonstrated requirement justifies it.

## 3. Required Product Features

### Authentication
- User registration, login, and logout
- Secure password hashing
- Protected frontend routes
- Authentication enforced by the backend on every protected endpoint
- Current-user endpoint
- Secure session handling and expiration
- User-specific data isolation

Choose one coherent authentication design. Prefer secure HttpOnly cookies for browser-based authentication when the deployment topology supports it. If cookie authentication is used, configure SameSite, Secure, domain, CORS credentials, and CSRF protections appropriately. Never store long-lived sensitive tokens in localStorage.

### Task management
- Create, list, retrieve, update, and delete tasks
- Task fields should include at least title, description, status, created timestamp, and updated timestamp
- Status values: `pending`, `in_progress`, `completed`
- Search, filtering, sorting, and pagination where useful
- Users may only access their own tasks
- Natural-language input must work without AI
- AI enhancement is optional and must fail gracefully; ordinary task creation must remain available if the AI provider is unavailable
- Preserve original user input if AI enhancement is added

### Time tracking
- Start and stop tracking for a task
- Persist each session as a time-log record
- Retrieve active session state
- Retrieve a user's time logs and task-specific time logs
- Calculate total time per task
- Display a live elapsed timer
- Restore active timer state after refresh and navigation
- Preserve historical logs

### Daily summary
- Total time tracked for the selected local calendar day
- Number of distinct tasks worked on that day
- Completed, pending, and in-progress task counts
- Recent time-log activity
- Per-task tracked time for the day

The current-day view must use an explicitly defined user/application timezone. Do not silently assume that UTC midnight equals the user's local day.

## 4. Data Model and Integrity

At minimum, model:
- Users
- Tasks
- TimeLogs

Use primary keys, foreign keys, indexes, appropriate uniqueness constraints, and created/updated timestamps.

Suggested relationships:
- One user owns many tasks.
- One task has many time logs.
- Each time log belongs to one user and one task.

Store timestamps as timezone-aware UTC values. Keep the user's timezone as an explicit setting or define and document a product-wide timezone policy.

### Time-log invariants
- A running session has `started_at` and no `ended_at`.
- A completed session has both `started_at` and `ended_at`.
- `ended_at` must be later than `started_at`.
- A session's user must own its task.
- Enforce at most one active timer per user if the product supports one active timer globally.
- Enforce critical invariants in the database as well as in application logic where PostgreSQL supports it. A partial unique index for one active session per user is recommended.
- Use transactions for start/stop operations.
- Protect against concurrent start requests and duplicate submissions.
- Do not silently delete historical time logs when a task is deleted. Choose and document a safe policy, such as soft deletion or restricted deletion.

The backend database is the source of truth for timer state and elapsed duration.

## 5. Timer Correctness

Never implement the timer as a frontend counter that is periodically saved as the authoritative duration.

The backend must persist the session start timestamp. The frontend may render a continuously updating display using the persisted start timestamp and a synchronized current-time reference.

On page load or refresh:
1. Fetch the active session from the backend.
2. Reconcile local UI state with the server response.
3. Display elapsed time based on timestamps.
4. Do not create a new session just because the page reloaded.

Start/stop endpoints must be safe against duplicate and concurrent requests. Define clear behavior for invalid operations and return meaningful HTTP responses. Do not allow users to start a timer on another user's task.

A browser closing or losing connectivity must not corrupt the persisted session. The session remains active until a valid stop operation or an explicitly designed recovery policy is applied.

## 6. API Design and Authorization

- Use versioned REST endpoints, such as `/api/v1`.
- Use consistent request and response schemas.
- Use appropriate HTTP status codes.
- Validate all request data on the backend.
- Derive the user identity from verified authentication context, never from a client-supplied user ID.
- Scope database reads, updates, and deletes by the authenticated user.
- Check ownership for nested resources such as task time logs.
- Prevent IDOR and cross-user data leakage.
- Return safe, consistent error responses.
- Do not expose stack traces, secrets, password hashes, or internal exception details.
- Add pagination for potentially large collections.
- Document the API using FastAPI's OpenAPI documentation.

Every endpoint that reads or changes private user data must independently enforce authentication and authorization. Frontend route guards are not security controls.

## 7. Security

- Use Argon2id or another reputable password hashing algorithm with secure parameters.
- Keep secrets in environment variables.
- Provide `.env.example` with placeholder values only.
- Configure CORS with explicit allowed origins.
- Use HTTPS in production.
- Configure secure cookie flags when cookies are used.
- Implement CSRF defenses for cookie-authenticated state-changing requests.
- Apply sensible request validation and size limits.
- Avoid logging credentials, tokens, or sensitive personal data.
- Keep dependencies reasonably current and avoid unnecessary packages.
- Never disable security checks just to make local development easier without documenting the development-only scope.

## 8. Frontend and UX

Required screens:
- Registration
- Login
- Dashboard
- Task list and task details
- Create/edit task
- Time-log history
- Settings, including timezone if user-configurable

UI expectations:
- Responsive desktop, tablet, and mobile layouts
- Consistent typography, spacing, color, and component behavior
- Clear navigation and page hierarchy
- Accessible labels, keyboard interaction, and focus states
- Loading, empty, error, and success states
- Confirmation for destructive actions
- Clear task status indicators
- No fake buttons or nonfunctional controls
- No hardcoded production statistics or fake task records

Use reusable components, typed API clients, and centralized API configuration. Keep server state in the server-state layer rather than duplicating it unnecessarily across local component state.

## 9. Validation and Error Handling

Use Pydantic on the backend and Zod/React Hook Form where appropriate on the frontend. Backend validation is authoritative.

Handle:
- Missing or malformed fields
- Invalid task status
- Unauthorized and forbidden access
- Missing resources
- Duplicate registration
- Invalid timer transitions
- Database conflicts
- Network errors
- Expired authentication
- AI provider failures, if AI is enabled

Return meaningful status codes, including appropriate use of 400, 401, 403, 404, 409, and 422. Do not return 200 for failed operations.

## 10. Testing Requirements

Backend tests should cover:
- Registration and login
- Invalid credentials and duplicate accounts
- Authentication requirements
- Cross-user isolation for tasks and time logs
- Task CRUD and status transitions
- Start and stop timer
- Duplicate/concurrent timer starts
- Repeated stop requests
- Invalid task ownership
- Time calculations
- Midnight-crossing sessions
- Timezone-aware daily summaries
- Empty datasets

Frontend tests should cover important flows:
- Authentication screens
- Task creation/editing/status changes
- Timer display and server reconciliation
- Loading, empty, and error states

Add integration or end-to-end tests for critical user journeys where practical. Tests must use isolated test data and must not depend on production services.

## 11. Code Quality

- Keep modules cohesive and appropriately sized.
- Use service-layer business logic; keep route handlers thin.
- Use repository abstractions only when they add real value.
- Use strict TypeScript and explicit Python types.
- Follow consistent formatting and linting.
- Avoid duplicated logic and premature abstraction.
- Do not leave dead code, debug prints, or unexplained TODOs.
- Do not suppress test failures or type errors without a justified, documented reason.
- Do not change unrelated files.

## 12. Deployment and Documentation

The repository must include:
- `README.md`
- `.env.example`
- `.gitignore`
- Docker configuration for local development
- Database migration instructions
- Backend and frontend startup instructions
- Test and lint commands
- Deployment instructions

README must accurately describe:
- Product features
- Technology stack
- Architecture
- Local setup
- Required environment variables
- Database setup and migrations
- How to run tests
- Live URL after actual deployment
- Reviewer credentials only if deliberately created and safe to share

Never invent a live URL, successful deployment, test result, or reviewer credential.

## 13. Delivery Priorities

Implement in this order:

1. Repository inspection and architecture approval
2. Project scaffolding and local development environment
3. Database schema and migrations
4. Authentication and authorization
5. Task CRUD
6. Time tracking engine
7. Daily summary APIs
8. Frontend foundation and authentication screens
9. Dashboard and task workflows
10. Timer and time-log UI
11. Frontend/backend integration
12. Tests, security review, and bug fixes
13. Deployment and README finalization

Do not begin a later phase while critical correctness or security issues remain in an earlier phase.

## 14. Definition of Done

A feature is done only when:
- Its implementation is complete, not a placeholder.
- It is connected to the real persistence/API layer where applicable.
- Authorization and validation are enforced.
- Relevant tests pass.
- Relevant lint/type/build checks pass.
- Failure and empty states are handled.
- Any known limitation is documented.

The whole project is ready for submission only when the required user journeys work in the deployed environment:
1. Register and log in.
2. Create, edit, complete, and delete a task.
3. Start a timer.
4. Refresh the page and see the same active timer.
5. Stop the timer and see a persisted time log.
6. See correct task totals and daily summary.
7. Confirm one user cannot access another user's data.
