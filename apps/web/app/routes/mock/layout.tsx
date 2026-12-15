import { NavLink, Outlet } from 'react-router';
import { Badge } from '~/components/ui/badge';
import { ThemeSwitch } from '~/components/ui/theme-switch';

const PAGES = [
  { to: '/mock/lab', label: 'TA · Lab' },
  { to: '/mock/review', label: 'TA · Review' },
  { to: '/mock/student', label: 'Student · Result' },
  { to: '/mock/states', label: 'States' },
];

export default function MockShell() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <NavLink to="/mock" className="flex items-center gap-2 font-bold tracking-tight">
              <span className="h-4 w-1 rounded-[1px] bg-danger" aria-hidden="true" />
              <span>LeeTKOB</span>
            </NavLink>
            <nav
              aria-label="Mock pages"
              className="flex items-center gap-4 overflow-x-auto text-sm"
            >
              {PAGES.map((p) => (
                <NavLink
                  key={p.to}
                  to={p.to}
                  className={({ isActive }) =>
                    [
                      'shrink-0 font-medium transition-colors',
                      isActive ? 'text-foreground' : 'text-muted hover:text-foreground',
                    ].join(' ')
                  }
                >
                  {p.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <ThemeSwitch />
            <Badge tone="warning">Mock</Badge>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
