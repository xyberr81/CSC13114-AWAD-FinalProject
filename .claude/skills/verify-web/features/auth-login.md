# Sign in and sign out

A user signs in with their email and password at `/login`, sees RFC 9457 `problem+json` feedback on bad credentials, lands on `/` with a persisted session, and can sign out from the header.

## Sub-features

- Valid TA login (`POST /v1/auth/login` → `200`, `GET /v1/me` → `200`, `GET /v1/classes` → `200`) redirects to `/` and shows the user's email and `TA` badge.
- Invalid password (`POST /v1/auth/login` → `401` `application/problem+json`) stays on `/login` and renders `role="alert"` with `Invalid credentials`.
- Clicking `Sign out` clears `localStorage['leetkob.session']` and returns to `/login`.

## How to get to it (user POV)

Open `$WEB_URL/login` (or `$WEB_URL/`, which redirects to `/login` when signed out), fill `Email` and `Password`, and click `Sign in`. Once on `/`, click `Sign out` in the top-right header.

## Driving it with verify-web

Preconditions: baseline preconditions in `features/README.md`.

Write `$R/auth-login.py`:

```python
allow_http_errors([401])

# 1. Invalid credentials show ProblemAlert
page.goto(f"{web_url}/login")
page.get_by_label("Email").fill(web_seed["users"]["ta"]["email"])
page.get_by_label("Password", exact=True).fill("wrong-password")
page.get_by_role("button", name="Sign in").click()
alert = page.get_by_role("alert")
alert.wait_for(state="visible")
assert "Invalid credentials" in alert.inner_text()
snap("invalid-creds")

# 2. Valid credentials sign in and load Classes dashboard
page.get_by_label("Password", exact=True).fill(web_seed["password"])
page.get_by_role("button", name="Sign in").click()
page.get_by_role("heading", name="Classes").wait_for(state="visible")
assert page.url.rstrip("/") == web_url.rstrip("/")
assert web_seed["users"]["ta"]["email"] in page.locator("header").inner_text()
assert "Verify class A" in page.locator("main").inner_text()
snap("signed-in")

# 3. Sign out returns to /login and clears session
page.get_by_role("button", name="Sign out").click()
page.get_by_role("heading", name="Sign in").wait_for(state="visible")
assert "/login" in page.url
stored = page.evaluate("window.localStorage.getItem('leetkob.session')")
assert stored is None
```

Run:

```bash
$W/drive.py "$R" auth-login "$R/auth-login.py"
```

Observable proof: `auth-login.json` has `status: "passed"`, `apiCalls` contains `POST /v1/auth/login` (`401` then `200`), `GET /v1/me` (`200`), and `GET /v1/classes` (`200`), plus `auth-login-invalid-creds.png`, `auth-login-signed-in.png`, and `auth-login-final.png`.

## Gotchas

- `prepare-db.js` seeds `ta@verify.local` with dummy password hash `'x'` (token-only). Always use `web-ta@verify.local` or `web-student@verify.local` from `$R/web-seed.json` when testing the login form.
- Browser logs a `Failed to load resource: the server responded with a status of 401` console error on the invalid-password step; call `allow_http_errors([401])` so `drive.py` treats only that expected 401 as non-fatal.
