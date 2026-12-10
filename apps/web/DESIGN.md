# LeeTKOB Web — Design System (`Chalkboard Slate`)

Every role slice (`routes/admin/`, `routes/ta/`, `routes/student/`) shares this visual language so
the app reads as one cohesive workbench. Read `.claude/skills/frontend/SKILL.md` alongside this
file.

## Aesthetic & Motif

- **Theme**: **Chalkboard Slate** — dark matte warm-graphite surfaces (`#16171a` / `#1e2025`),
  off-white ink (`#ecece8`), crisp `1px` borders (`#2b2e36`), and zero decorative fluff.
- **Motif**: **The diagnostic gutter** — a `2px–4px` left border bar (`border-l-2 border-l-danger`
  or `bg-danger`) marks the brand wordmark, error alerts, and flagged C++ evidence lines. Reuse this
  gutter motif for code line highlights and review callouts.

## Color Tokens (`app/app.css`)

Always use semantic Tailwind tokens — never raw hex values or Tailwind palette colors (`gray-*`,
`blue-*`, `indigo-*`, `purple-*`).

| Token                                    | Value                 | Use                                                  |
| ---------------------------------------- | --------------------- | ---------------------------------------------------- |
| `bg-background`                          | `#16171a`             | Page canvas, sticky header, input wells              |
| `bg-surface`                             | `#1e2025`             | Cards, tables, dialogs, code panels                  |
| `bg-surface-muted`                       | `#26282e`             | Subtle hover fills, table headers, secondary badges  |
| `border-border`                          | `#2b2e36`             | Hairline dividers and card edges                     |
| `border-border-strong`                   | `#3a3e48`             | Interactive borders, secondary buttons, inputs       |
| `text-foreground`                        | `#ecece8`             | Primary text and headings                            |
| `text-muted`                             | `#9a9ca4`             | Secondary labels, timestamps, line numbers           |
| `bg-primary` / `text-primary-foreground` | `#ecece8` / `#16171a` | Primary CTA buttons                                  |
| `danger` / `danger-surface`              | `#e05a4f` / `14%`     | `violation` verdicts, destructive actions, errors    |
| `warning` / `warning-surface`            | `#d99b26` / `14%`     | `unsure` verdicts, keyboard focus rings, Admin badge |
| `success` / `success-surface`            | `#4ea87b` / `14%`     | `pass` / `Accepted` verdicts, published state        |

## Typography & Density

- **UI**: `DM Sans` (`font-sans`). Build hierarchy with weight (`font-medium`, `font-semibold`) and
  color (`text-foreground` vs `text-muted`), not oversized headings (`text-xl` page title, `text-base`
  card title, `text-sm` body).
- **Code & identifiers**: `JetBrains Mono` (`font-mono`) with `tabular-nums` for class codes
  (`CSC13114`), constraint codes (`NO_STD_SORT`), line numbers, scores, and C++ snippets.

## Shared Primitives (`app/components/ui/`)

Use these before building new UI:

- `Button` (`primary`, `secondary`, `ghost`, `danger`; `sm`, `md`) — one button pair per view.
- `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `Input`, `Textarea`
- `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`
- `Badge` (`neutral`, `primary`, `success`, `warning`, `danger`)
- `Dialog`, `DialogTrigger`, `DialogBackdrop`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogClose`
- `Tabs`, `TabsList`, `TabsTab`, `TabsPanel`
- `Table`, `TableHead`, `TableBody`, `TableRow`, `TableHeaderCell`, `TableCell`
- `PageHeader`, `EmptyState`, `ProblemAlert`

Keep radius consistent (`rounded-[5px]` controls, `rounded-[6px]` panels, `rounded-[4px]` badges)
and boxes at most two levels deep.

## Never

- Never use pure `#000000`, violet/lavender accents, neon/outer glows, or gradient text/backgrounds.
- Never add eyebrow chips above headings, decorative indicator dots, or filler marketing copy.
- Never hand-roll modals, tabs, or dropdowns when `@ui-sdk/react` ships the primitive.
- Never put role-specific components in `app/components/ui/` — keep them in `routes/<role>/_components/`.
