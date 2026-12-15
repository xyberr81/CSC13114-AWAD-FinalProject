# LeeTKOB Web verification map

The maintained source for verifying `apps/web` user-facing behaviour end to end against the real Fastify API and PostgreSQL. Read this index, then follow the matching feature file. Harness: the scripts in [`../SKILL.md`](../SKILL.md).

## Baseline preconditions

- A run started with `R=$(.claude/skills/verify-web/scripts/up.sh | tail -1)` from the repo root.
- `.claude/skills/verify-web/scripts/doctor.sh "$R"` exits `0`.
- `$R/web-seed.json` contains `web-ta@verify.local` (TA in `CSC-A`) and `web-student@verify.local` (student in `CSC-A`), both with password `verify-pass-1234`.
- Never drive an instance this run did not start.

## Driving conventions

- `W=.claude/skills/verify-web/scripts`. Run scenarios via `$W/drive.py "$R" <feature-id>-<step> <scenario.py>`.
- Put temporary scenario scripts inside `$R/` (e.g. `$R/scenario.py`) so the git working tree stays clean.
- Always clean up with `$W/down.sh "$R"` and confirm `$R/evidence/` still contains the PNG and JSON artifacts.

## Proof and skip reporting

- Proof is the saved `$R/evidence/<name>.json` (showing `status: "passed"`, `finalUrl`, and the real `/v1/*` status codes) plus the saved screenshots (`-final.png`, etc.).
- Report each sub-feature as **verified** (with evidence filenames), **failed** (expected vs actual), or **not driven** (missing precondition). Never claim a sub-feature verified via another one.

## Feature entry contract

Each feature file has an H1 title and one summary paragraph, followed by four H2s in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify-web` (starting with `Preconditions:`), and `Gotchas`.

## Features

- [Sign in and sign out](./auth-login.md): `/login` form, valid sign-in, RFC 9457 `problem+json` error display, and signing out from the app header.
- [Auth route guards](./auth-guard.md): React Router v8 `clientMiddleware` redirects for unauthenticated users, signed-in users visiting `/login`, and expired/invalid sessions.
- [Classes dashboard](./classes-dashboard.md): authenticated `/` view showing the caller's role badge and enrolled classes from `GET /v1/classes`.

## Planned, not built yet

Add a feature file here as each new screen is implemented in `apps/web`:

- Admin screen: create accounts (`POST /v1/users`), create classes (`POST /v1/classes`), assign TAs
- Class & Lab view: list labs (`GET /v1/classes/:classId/labs`), create lab (TA), view lab statement & constraints
- Student submission screen: C++ CodeMirror editor (`POST /v1/labs/:labId/submissions`) + live judging polling (`GET /v1/submissions/:submissionId`)
- TA review queue & human gate: queue (`GET /v1/labs/:labId/review-queue`), code + evidence line review (`GET /v1/submissions/:submissionId/review`), verdict decision (`PUT .../decision`), and publish (`POST /v1/labs/:labId/publish`)
