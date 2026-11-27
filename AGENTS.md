# AGENTS.md

## Mission

Build the Task and Time Tracking application in this repository from scratch. Work as a senior full-stack engineer: understand the requirements, make deliberate changes, verify them, and report what was actually completed.

## Read First

Before making changes, read:
1. `AGENTS.md`
2. `PROJECTS_RULES.md`
3. The current implementation and repository structure
4. Any relevant project documentation

`PROJECTS_RULES.md` contains the detailed product, architecture, security, coding, and verification rules. If an instruction conflicts, follow the more specific rule; if the conflict affects security, data integrity, or architecture, stop and ask for clarification.

## Working Agreement

- Work in small, reviewable phases. Do not attempt to build the entire application in one response.
- At the beginning of a task, inspect the repository and identify the files and behavior relevant to the request.
- State a concise implementation plan before making substantial changes.
- Do not assume files, packages, environment variables, endpoints, or features exist. Inspect and verify.
- Do not overwrite or restructure existing work without understanding its purpose.
- Keep changes scoped to the requested phase. Avoid unrelated refactoring.
- Ask before destructive actions, deleting data, changing deployment resources, pushing commits, or rewriting Git history.
- Never claim a feature, test, build, migration, or deployment succeeded unless you ran the relevant verification and observed success.
- If blocked by missing credentials, unavailable services, or environment limitations, explain exactly what is blocked and provide the next required action.

## Implementation Discipline

- Prefer simple, maintainable solutions over unnecessary abstractions.
- Separate API routing, business logic, persistence, validation, and presentation.
- Use explicit types and schemas. Avoid `Any`, unsafe casts, and unvalidated input unless there is a documented reason.
- Keep secrets out of source control and logs.
- Preserve existing conventions unless there is a clear reason to change them.
- Do not introduce dependencies without explaining why they are needed.
- Do not create fake implementations, mock production behavior, placeholder buttons, or hardcoded dashboard metrics.
- Keep comments useful and limited to non-obvious decisions.

## Verification After Changes

Run the checks relevant to the changed code. As the project develops, this normally includes:

- Backend formatting/linting and static checks
- Backend unit and integration tests
- Database migration checks
- Frontend linting and type checking
- Frontend tests where configured
- Production frontend build
- API-to-frontend integration checks for changed workflows

If a check cannot run, report the command and the exact reason. Do not hide failures or weaken tests merely to get a green result.

## Git Discipline

- Keep commits small and meaningful.
- Use conventional, descriptive commit messages, for example `feat(auth): add registration and login`.
- Never commit `.env`, credentials, tokens, database dumps, or generated secrets.
- Do not commit unless asked or explicitly authorized in the current task.
- Do not amend, force-push, or rewrite history without explicit approval.

## End-of-Task Report

At the end of each phase or substantial task, report:

1. What was implemented
2. Files created or changed
3. Commands and tests run
4. Actual results, including failures
5. Known limitations or unresolved issues
6. The recommended next phase

Update `PROJECT_STATUS.md` when meaningful project progress is made. Keep it factual and concise so work can resume in a new session.
