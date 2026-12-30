import { KeyRound, LogOut } from 'lucide-react';
import { Link, Outlet, useNavigate } from 'react-router';
import { adminHomeMiddleware, requireAuthMiddleware, sessionContext } from '~/auth/middleware';
import { clearSession, type UserRole } from '~/auth/session';
import { AppFooter } from '~/components/app-footer';
import { Badge, type BadgeTone } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { ThemeButton } from '~/components/ui/theme-button';
import type { Route } from './+types/layout';

export const clientMiddleware = [requireAuthMiddleware, adminHomeMiddleware];

export function clientLoader({ context }: Route.ClientLoaderArgs) {
  return { user: context.get(sessionContext) };
}

const ROLE_TONE: Record<UserRole, BadgeTone> = {
  admin: 'warning',
  ta: 'primary',
  student: 'neutral',
};

const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  ta: 'TA',
  student: 'Student',
};

const NAV_BY_ROLE: Record<UserRole, readonly { to: string; label: string }[]> = {
  admin: [
    { to: '/admin/classes', label: 'Classes' },
    { to: '/admin/users', label: 'Accounts' },
  ],
  ta: [{ to: '/', label: 'Classes' }],
  student: [{ to: '/', label: 'Classes' }],
};

export default function AppShell({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();
  const { user } = loaderData;

  async function handleSignOut() {
    clearSession();
    await navigate('/login');
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-6">
            <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
              <span className="h-4 w-1 rounded-[1px] bg-danger" aria-hidden="true" />
              <span>LeeTKOB</span>
            </Link>
            <nav aria-label="Primary" className="flex items-center gap-3 text-sm sm:gap-4">
              {NAV_BY_ROLE[user.role].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="font-medium text-muted transition-colors hover:text-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3">
            <ThemeButton />
            <span className="hidden sm:inline-flex">
              <Badge tone={ROLE_TONE[user.role]}>{ROLE_LABEL[user.role]}</Badge>
            </span>
            <span className="hidden font-mono text-xs text-muted md:inline">{user.email}</span>
            <Link
              to="/password"
              className="inline-flex h-8 items-center justify-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground max-sm:w-8"
            >
              <KeyRound className="size-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Password</span>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleSignOut()}
              className="max-sm:w-8 max-sm:px-0"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet context={{ user }} />
      </main>

      <AppFooter />
    </div>
  );
}
