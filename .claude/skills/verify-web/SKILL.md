---
name: verify-web
description: Launch a throw-away full-stack LeeTKOB instance (Postgres + Fastify API + Vite web UI on random ports) and drive apps/web in headless Chromium via Playwright, keeping screenshots, network traces, and logs as evidence. Use to prove a frontend change works end to end against the real API, beyond Vitest/MSW unit tests.
---

# Verify LeeTKOB Web (`apps/web`)

LeeTKOB's browser surface lives in `apps/web` (`@leetkob/web`: React 19, React Router v8 SPA, `@ui-sdk/react`, Tailwind v4, TanStack Query). Verification means: launch a private full-stack instance (isolated Postgres container + Fastify API + Vite dev server proxying `/v1`), drive the UI in real headless Chromium as a user does, and keep the screenshots and `/v1/*` network trace as proof.

Feature recipes live in [`features/README.md`](features/README.md); read that index before driving anything.

Run everything from the repo root. The helpers live in `.claude/skills/verify-web/scripts/`; below, `W=.claude/skills/verify-web/scripts`.

## Launch

```bash
W=.claude/skills/verify-web/scripts
R=$($W/up.sh | tail -1)   # e.g. /abs/path/.verify/20261209-154500-12345
```

`up.sh` takes ~8 seconds and prints `web-up: ready (<WEB_URL>)` followed by the run directory `$R`. It:

1. delegates to `.claude/skills/verify/scripts/up.sh` to start an isolated `postgres:17` container, run all Drizzle migrations, seed `seed.json`, and launch Fastify on a random `API_PORT` (with `env -i`: **`.env` is never read**);
2. registers real password-authenticated users (`web-ta@verify.local`, `web-student@verify.local`, password `verify-pass-1234`) via `POST /v1/users` and enrolls them in `classA` (`CSC-A` / `Verify class A`), writing `$R/web-seed.json`;
3. starts `npm run dev -w @leetkob/web` in its own process group (`setsid`) on a random `WEB_PORT` with `API_TARGET=$BASE_URL` (same-origin `/v1` proxy);
4. waits until both `GET $WEB_URL/login` returns `200` and `GET $WEB_URL/v1/health` returns `{"status":"ok"}`.

Two runs never share ports, containers, or databases, so parallel verifications are safe. Never drive a user's `localhost:5173` dev server.

## Doctor

```bash
$W/doctor.sh "$R"
```

Read-only. Exits `0` only when:

- `.claude/skills/verify/scripts/doctor.sh "$R"` passes (Postgres, migrations, API process, `/v1/health`, git tree);
- the Vite process group `WEB_PGID` is alive;
- `$WEB_URL/login` returns `200` and `$WEB_URL/v1/health` proxies `{"status":"ok"}`;
- `$R/web-seed.json` exists.

Run `doctor.sh` first whenever a browser step behaves unexpectedly.

## Drive

Drive the UI with `$W/drive.py`, which launches headless Chromium via Playwright (`1280×800`), injects `page`, `web_url`, `api_url`, `run_dir`, `seed`, `web_seed`, `snap(tag)`, and `allow_http_errors(codes)`, and saves evidence into `$R/evidence/`:

```bash
$W/drive.py "$R" <evidence-name> <scenario.py>
```

Selector rules:

- Prefer accessible roles and labels (`page.get_by_label("Email")`, `page.get_by_role("button", name="Sign in")`, `page.get_by_role("alert")`, `page.get_by_role("heading", name="Classes")`) over CSS classes or coordinates.
- `@ui-sdk/react` controls always wire `FieldLabel` → `Input` via `for`/`id`/`aria-labelledby`, so `get_by_label(...)` is stable.
- Do not inject tokens directly into `localStorage` to bypass `/login` unless the scenario specifically tests an expired/corrupted stored session (see `features/auth-guard.md`).

## Evidence

Every `$W/drive.py` run writes:

- `$R/evidence/<evidence-name>-<tag>.png` (every `snap(tag)` call plus `-final.png` or `-failure.png`)
- `$R/evidence/<evidence-name>.json` (status, final URL, every `/v1/*` HTTP call with status code, screenshot paths, console/page errors)

Proof standards:

- Exercise the real user path through the browser UI; never call internal state setters or mock `/v1/*` during live verification.
- Capture both the action and the resulting state (`snap("before")` / `snap("after")` or intermediate steps) plus the `/v1/*` response codes in the JSON trace.
- Any uncaught `pageerror` or unexpected `console.error` fails the run (exit code 1). Scenarios that deliberately trigger a 4xx (e.g. wrong password → `401`) call `allow_http_errors([401])`.
- When a UI action writes to Postgres, pair it with `.claude/skills/verify/scripts/sql.sh "$R" <name> "<sql>"` to verify the database side effect.

## Cleanup

```bash
$W/down.sh "$R"
```

Stops only the `WEB_PGID` Vite process group started by `up.sh`, then calls `.claude/skills/verify/scripts/down.sh "$R"` to stop the API process group and remove the throw-away Postgres container. Never kills by process name.

**Evidence survives teardown:** `$R/evidence/`, `$R/web.log`, `$R/api.log`, `$R/seed.json`, and `$R/web-seed.json` remain on disk after `down.sh`. Always run `down.sh "$R"` even when a drive step fails.

## Helpers

| Script      | Purpose                                                    | Invocation                              |
| ----------- | ---------------------------------------------------------- | --------------------------------------- |
| `up.sh`     | Launch Postgres + API + web seed + Vite on random ports    | `R=$($W/up.sh \| tail -1)`              |
| `doctor.sh` | Read-only health check of API, Postgres, Vite, and proxy   | `$W/doctor.sh "$R"`                     |
| `drive.py`  | Run a Playwright scenario and record PNG + JSON evidence   | `$W/drive.py "$R" <name> <scenario.py>` |
| `down.sh`   | Tear down Vite, API, and Postgres container; keep evidence | `$W/down.sh "$R"`                       |
