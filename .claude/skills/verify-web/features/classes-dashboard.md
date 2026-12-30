# Classes dashboard

After signing in, `/` displays the caller's role badge in the header and lists every class returned by `GET /v1/classes`.

## Sub-features

- TA (`web-ta@verify.local`) sees the `TA` badge and enrolled class `CSC-A` (`Verify class A`), and does not see `CSC-B`.
- Student (`web-student@verify.local`) sees the `Student` badge, student-specific subtitle, and enrolled class `CSC-A` (`Verify class A`).

## How to get to it (user POV)

Sign in at `$WEB_URL/login` as a TA or student; the app lands on `$WEB_URL/` showing the `Classes` heading and class cards.

## Driving it with verify-web

Preconditions: baseline preconditions in `features/README.md`.

Write `$R/classes-student.py`:

```python
page.goto(f"{web_url}/login")
page.get_by_label("Email").fill(web_seed["users"]["student"]["email"])
page.get_by_label("Password", exact=True).fill(web_seed["password"])
page.get_by_role("button", name="Sign in").click()

page.get_by_role("heading", name="Classes").wait_for(state="visible")
assert "Student" in page.locator("header").inner_text()
main_text = page.locator("main").inner_text()
assert "CSC-A" in main_text
assert "Verify class A" in main_text
assert "CSC-B" not in main_text
snap("student-classes")
```

Run:

```bash
$W/drive.py "$R" classes-student "$R/classes-student.py"
```

Observable proof: `classes-student.json` shows `status: "passed"` with `GET /v1/classes` returning `200`, and `classes-student-student-classes.png` shows the `CSC-A` card and `Student` badge.

## Gotchas

- `web-seed.json` enrolls `web-ta@verify.local` and `web-student@verify.local` only in `classA` (`CSC-A`). Neither should see `CSC-B` (`Verify class B`).
