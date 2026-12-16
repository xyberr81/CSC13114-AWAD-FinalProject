# LeeTKOB TA UI Hillclimb — Builder Brief

## Scope

- Work ONLY in the named worktree and modify ONLY the files listed in your task.
- Make one focused, high-leverage visual/layout change per version matching the stated hypothesis. Leave every unmentioned placement, route, API call, and behavior untouched.
- Never modify `docs/contract/`, `package.json`, `package-lock.json`, `apps/api/`, or existing test expectations to make a check pass.

## Design System (`apps/web/DESIGN.md`)

- Semantic Chalkboard Slate tokens ONLY (`bg-canvas`, `bg-surface`, `bg-subtle`, `text-ink`, `text-muted`, `border-hairline`, `text-primary`, `bg-success-surface`, `text-warning`, `bg-danger-surface`, etc.). Never introduce raw hex values or Tailwind palette classes (`bg-slate-*`, `text-red-*`, etc.).
- Typography: Plus Jakarta Sans for UI, JetBrains Mono (`font-mono tabular-nums`) for code, IDs, deductions, timestamps, and counts.
- Radii: `4px` (`rounded-[4px]`) for badges/chips/inline code, `5px` (`rounded-[5px]`) for inputs/buttons, `6px` (`rounded-[6px]`) for cards/panels.
- Box depth <= 2. Single diagnostic-gutter motif (`border-l-2` + semantic surface tint).
- Use `@ui-sdk/react` wrappers in `apps/web/app/components/ui/` — never hand-roll ARIA dialogs, tabs, popovers, selects, or collapsibles.

## Rejected by Owner (NEVER reintroduce)

- No eyebrow chips or badges above headings (`CSC13114` breadcrumb must stay plain text).
- No native `<input type="number">`, `<input type="date">`, or `<input type="time">` spinners.
- No hardcoded constraint quick-add presets (`NO_STD_SORT`, `NO_GLOBALS`).
- No filler copy ("Labs & constraint reviews", "Sent as RFC 3339...", redundant descriptions).
- No separate floating icon buttons detached from date/time inputs.
- No 4-box KPI stat grids when a single progress row communicates the state better.

## Verify

1. Run `npm run lint && npm run format:check && npm run typecheck && npm test -w @leetkob/web` in the worktree.
2. Never commit with `Co-Authored-By` or AI attribution lines (`AGENTS.md` forbids them).
3. Report the files changed and any measured CSS/layout values. Do NOT self-judge or estimate scores.
