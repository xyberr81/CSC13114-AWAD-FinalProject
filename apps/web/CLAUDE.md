# LeeTKOB Web (`apps/web`) — rules for coding agents

## Stack

- **React 19 + Vite 8 + React Router v8** (Framework Mode, `ssr: false` SPA).
- **Vercel UI SDK** (`@ui-sdk/react` + `@ui-sdk/core`) + **Tailwind CSS v4** + `lucide-react`.
- **TanStack Query** (`@tanstack/react-query`) + `openapi-fetch` + `openapi-react-query` (`$api`).
- **Vitest + React Testing Library + MSW v3** (`test/`).

## Skills & Local Docs

- Read [DESIGN.md](./DESIGN.md) and use the **`frontend`** skill (`.claude/skills/frontend/SKILL.md`)
  plus the **`ui-sdk`** skill (`.claude/skills/ui-sdk/SKILL.md`) whenever building or modifying UI.
- Read version-matched `@ui-sdk` docs directly from `node_modules` instead of guessing from memory:
  - Index: `node_modules/@ui-sdk/react/docs/llms.txt`
  - Component pages: `node_modules/@ui-sdk/react/docs/components/<name>.md`
  - Agent bridge (`createAgent`): `node_modules/@ui-sdk/react/docs/agents.md`
  - Never read compiled `dist/*.js`; rely on `docs/` and `.d.ts` files.

## Conventions

### React Router v8

- Import from `react-router` or `react-router/dom`. Never import `react-router-dom` (removed in v8).
- Routes are organized in vertical slices by role under `app/routes/`:
  - `routes/auth/` (public auth), `routes/app/` (shared authenticated shell), `routes/admin/`,
    `routes/ta/`, and `routes/student/`.
  - Each role owns its own `routes/<role>/routes.ts` (spread into `app/routes.ts`), its own
    `layout.tsx` (`clientMiddleware = [requireRole(['<role>'])]`), and its own colocated
    `routes/<role>/_components/`. Only promote components to `app/components/ui/` when shared by 2+
    roles.
  - Route types are generated at `./+types/<route>` by `react-router typegen` (run automatically by
    `npm run typecheck`, `prelint`, and `pretest`).
- Enforce auth and role guards in `clientMiddleware` using `createContext`
  (`app/auth/middleware.ts`), never in component `useEffect` hooks.
- Throwing `redirect(...)` from middleware/loaders is standard in RR8.

### Vercel UI SDK & Styling

- Import each component from its own entry (`@ui-sdk/react/button`, `@ui-sdk/react/field`,
  `@ui-sdk/react/input`, etc.), never from `@ui-sdk/core/internal/*`.
- Use `ComponentProps<typeof UiButton>` when wrapping `@ui-sdk/react` components (the exported
  `*Props` types from `@ui-sdk/core` are core option types, not React element props).
- Keep `@import '@ui-sdk/core/layer.css';` above `@import 'tailwindcss';` in `app/app.css`.
- Style states via Tailwind `data-*` variants (`data-pending:`, `data-invalid:`, `data-pressed:`,
  `data-open:`) and theme tokens in `app/app.css`.
- Don't hand-roll interactive ARIA widgets (`role="dialog"`, `"listbox"`, `"menu"`, `"tablist"`,
  `"switch"`, etc.) — use the matching `@ui-sdk/react` component.
- Always name controls via label parts (`FieldLabel`, `DialogTitle`, etc.) or `aria-label` so both
  screen readers and `createAgent` can target them.

### Typed API & Errors

- Call the backend through `$api.useQuery` / `$api.useMutation` or `fetchClient` in
  `app/api/client.ts`.
- After changing any route or schema in `apps/api`, run `npm run openapi:gen` from the repo root to
  regenerate `app/api/schema.d.ts` (runs offline, no server required).
- Surface RFC 9457 `application/problem+json` errors with `toApiProblemError()` + `<ProblemAlert />`
  (`app/api/problem.ts`), and map `error.fieldErrors()` onto `<Field invalid={...}>` + `<FieldError>`.

### Testing & Verification

- Put tests in `apps/web/test/*.test.{ts,tsx}` using Vitest + Testing Library + the shared MSW v3
  `server` from `test/setup.ts`.
- Run from the repo root before finishing:
  - `npm run lint`
  - `npm run format:check`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
