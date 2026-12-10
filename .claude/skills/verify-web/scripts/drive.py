#!/opt/miniforge/bin/python3
"""Drive apps/web in headless Chromium with Playwright and save screenshot + JSON evidence.

Usage:
  .claude/skills/verify-web/scripts/drive.py <run-dir> <evidence-name> <scenario-py>

The scenario script executes with these globals available:
  page       -- Playwright Page (viewport 1280x800)
  web_url    -- e.g. http://127.0.0.1:41234
  api_url    -- e.g. http://127.0.0.1:41233
  run_dir    -- Path to the .verify/<run-id> directory
  seed       -- parsed seed.json dict
  web_seed   -- parsed web-seed.json dict
  snap(tag)  -- saves <run-dir>/evidence/<evidence-name>-<tag>.png
  allow_http_errors(codes) -- set of expected 4xx/5xx status codes for this scenario

Fails with exit code 1 if any uncaught pageerror or console error occurs.
"""
import json
import pathlib
import sys
from playwright.sync_api import sync_playwright


def parse_env(path: pathlib.Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in path.read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


def main() -> int:
    if len(sys.argv) != 4:
        print("usage: drive.py <run-dir> <evidence-name> <scenario.py>", file=sys.stderr)
        return 2

    run_dir = pathlib.Path(sys.argv[1])
    evidence_name = sys.argv[2]
    scenario_path = pathlib.Path(sys.argv[3])

    env = parse_env(run_dir / "env")
    web_url = env["WEB_URL"]
    api_url = env["BASE_URL"]
    seed = json.loads((run_dir / "seed.json").read_text())
    web_seed = json.loads((run_dir / "web-seed.json").read_text())
    evidence_dir = run_dir / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []
    page_errors: list[str] = []
    api_calls: list[dict[str, object]] = []
    screenshots: list[str] = []
    allowed_http_errors: set[int] = set()

    def allow_http_errors(codes: list[int] | set[int]) -> None:
        allowed_http_errors.update(codes)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 800})
        page = context.new_page()

        def on_console(msg) -> None:
            if msg.type == "error":
                console_errors.append(msg.text)

        def on_pageerror(err) -> None:
            page_errors.append(str(err))

        def on_response(resp) -> None:
            if "/v1/" in resp.url:
                api_calls.append(
                    {
                        "method": resp.request.method,
                        "url": resp.url,
                        "status": resp.status,
                    }
                )

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)

        def snap(tag: str) -> str:
            out = evidence_dir / f"{evidence_name}-{tag}.png"
            page.screenshot(path=str(out), full_page=True)
            screenshots.append(str(out))
            return str(out)

        scenario_code = scenario_path.read_text()
        exec_globals = {
            "__name__": "__scenario__",
            "page": page,
            "web_url": web_url,
            "api_url": api_url,
            "run_dir": run_dir,
            "seed": seed,
            "web_seed": web_seed,
            "snap": snap,
            "allow_http_errors": allow_http_errors,
        }

        status = "passed"
        error_text: str | None = None
        try:
            exec(compile(scenario_code, str(scenario_path), "exec"), exec_globals)
            snap("final")
        except Exception as exc:
            status = "failed"
            error_text = f"{type(exc).__name__}: {exc}"
            snap("failure")
        finally:
            final_url = page.url
            browser.close()

    # Filter out expected browser "Failed to load resource: status 401" console messages
    # when the scenario explicitly allowed that HTTP status.
    unexpected_console = [
        m
        for m in console_errors
        if not any(f"status of {code}" in m for code in allowed_http_errors)
    ]

    if status == "passed" and (page_errors or unexpected_console):
        status = "failed"
        error_text = f"page_errors={page_errors} console_errors={unexpected_console}"

    report = {
        "evidence": evidence_name,
        "status": status,
        "error": error_text,
        "finalUrl": final_url,
        "apiCalls": api_calls,
        "screenshots": screenshots,
        "pageErrors": page_errors,
        "consoleErrors": console_errors,
    }
    report_path = evidence_dir / f"{evidence_name}.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
    return 0 if status == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
