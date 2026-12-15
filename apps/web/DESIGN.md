# LeeTKOB Web — Design System (`Chalkboard Slate`)

Every role slice (`routes/admin/`, `routes/ta/`, `routes/student/`) shares this visual language so
the app reads as one cohesive workbench. Read `.claude/skills/frontend/SKILL.md` alongside this
file.

## Aesthetic & Motif

- **Theme**: **Chalkboard Slate** in two modes. Dark: matte warm-graphite surfaces (`#16171a` /
  `#1e2025`), off-white ink (`#ecece8`). Light: warm paper surfaces (`#f5f4f0` / `#ffffff`),
  graphite ink (`#1e2025`). Both: crisp `1px` borders and zero decorative fluff.
- **Switching**: `ThemeButton` (`app/components/ui/theme-button.tsx`), an icon-only ghost button,
  sits in every header and on `/login`. It shows the theme a press turns on (sun in dark mode, moon
  in light mode); its `aria-label` says the same in words. The choice is stored in `localStorage`
  (`leetkob.theme`); with none stored, the OS preference decides, and dark is the fallback.
  `app/theme.ts` sets `.dark` on `<html>` before the first paint, so a reload never flashes the
  other theme.
- **Motif**: **The diagnostic gutter** — a `2px–4px` left border bar (`border-l-2 border-l-danger`
  or `bg-danger`) marks the brand wordmark, error alerts, and flagged C++ evidence lines. Reuse this
  gutter motif for code line highlights and review callouts.

## Color Tokens (`app/app.css`)

Always use semantic Tailwind tokens — never raw hex values or Tailwind palette colors (`gray-*`,
`blue-*`, `indigo-*`, `purple-*`). Each token is a `--lk-*` variable with a light value on `:root`
and a dark value on `.dark`, so a component written with tokens works in both modes with no
`dark:` variant. Reach for `dark:` only when a mode needs a different shape, not a different color.
In light mode, every text token keeps at least 4.5:1 contrast on `background`, `surface`, and its
own tinted `*-surface`; keep it that way when changing a value.

| Token                                    | Dark                  | Light                 | Use                                                  |
| ---------------------------------------- | --------------------- | --------------------- | ---------------------------------------------------- |
| `bg-background`                          | `#16171a`             | `#f5f4f0`             | Page canvas, sticky header, input wells              |
| `bg-surface`                             | `#1e2025`             | `#ffffff`             | Cards, tables, dialogs, code panels                  |
| `bg-surface-muted`                       | `#26282e`             | `#ecebe6`             | Subtle hover fills, table headers, secondary badges  |
| `border-border`                          | `#2b2e36`             | `#e0ded7`             | Hairline dividers and card edges                     |
| `border-border-strong`                   | `#3a3e48`             | `#bcb9b0`             | Interactive borders, secondary buttons, inputs       |
| `text-foreground`                        | `#ecece8`             | `#1e2025`             | Primary text and headings                            |
| `text-muted`                             | `#9a9ca4`             | `#5d6069`             | Secondary labels, timestamps, line numbers           |
| `bg-primary` / `text-primary-foreground` | `#ecece8` / `#16171a` | `#1e2025` / `#f5f4f0` | Primary CTA buttons                                  |
| `danger` / `danger-surface`              | `#e05a4f` / `14%`     | `#a83f35` / `10%`     | `violation` verdicts, destructive actions, errors    |
| `warning` / `warning-surface`            | `#d99b26` / `14%`     | `#8a5a00` / `10%`     | `unsure` verdicts, keyboard focus rings, Admin badge |
| `success` / `success-surface`            | `#4ea87b` / `14%`     | `#276a49` / `10%`     | `pass` / `Accepted` verdicts, published state        |

## Typography & Density

- **UI**: `DM Sans` (`font-sans`). Build hierarchy with weight (`font-medium`, `font-semibold`) and
  color (`text-foreground` vs `text-muted`), not oversized headings (`text-xl` page title, `text-base`
  card title, `text-sm` body).
- **Code & identifiers**: `JetBrains Mono` (`font-mono`) with `tabular-nums` for class codes
  (`CSC13114`), constraint codes (`NO_STD_SORT`), line numbers, scores, and C++ snippets.

## Shared Primitives (`app/components/ui/`)

Use these before building new UI:

- `Button` (`primary`, `secondary`, `ghost`, `danger`; `sm`, `md`, `icon`) — one button pair per view.
  `icon` is square and needs an `aria-label`.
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
