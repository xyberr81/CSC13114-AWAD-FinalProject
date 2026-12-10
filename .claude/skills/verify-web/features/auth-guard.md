# Auth route guards

React Router v8 `clientMiddleware` protects `/` from unauthenticated visitors, redirects signed-in users away from `/login`, and clears invalid or expired tokens against `GET /v1/me`.

## Sub-features

- Unauthenticated navigation to `/` redirects to `/login`.
- Signed-in navigation to `/login` redirects to `/`.
- A stored session with an invalid/expired token fails `GET /v1/me` (`401`), clears `localStorage['leetkob.session']`, and redirects to `/login`.

## How to get to it (user POV)

Visit `$WEB_URL/` in a fresh browser (redirects to `/login`); after signing in, visit `$WEB_URL/login` (redirects back to `/`); if the token expires or is invalidated, navigating to `$WEB_URL/` returns to `/login`.

## Driving it with verify-web

Preconditions: baseline preconditions in `features/README.md`.

Write `$R/auth-guard.py`:

```python
allow_http_errors([401])

# 1. Unauthenticated / -> /login
page.goto(f"{web_url}/")
page.get_by_role("heading", name="Sign in").wait_for(state="visible")
assert "/login" in page.url
snap("anon-redirect")

# 2. Tampered token gets rejected by GET /v1/me and cleared
page.evaluate("""() => {
  window.localStorage.setItem('leetkob.session', JSON.stringify({
    token: 'not-a-valid-jwt',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    user: { id: 1, email: 'fake@verify.local', role: 'ta' }
  }));
}""")
page.goto(f"{web_url}/")
page.get_by_role("heading", name="Sign in").wait_for(state="visible")
assert "/login" in page.url
assert page.evaluate("window.localStorage.getItem('leetkob.session')") is None
snap("invalid-token-cleared")
```

Run:

```bash
$W/drive.py "$R" auth-guard "$R/auth-guard.py"
```

Observable proof: `auth-guard.json` has `status: "passed"` and `GET /v1/me` returning `401`.

## Gotchas

- `readSession()` drops locally expired sessions before calling `GET /v1/me`. To exercise the server-side `401` path, set a future `expiresAt` with a bad JWT (as above) or use `seed["tokens"]["expiredStudent"]` with a future `expiresAt` in storage.
