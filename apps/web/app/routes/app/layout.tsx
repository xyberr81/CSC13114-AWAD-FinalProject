import { LogOut, ShieldCheck } from 'lucide-react';
import { Link, Outlet, useNavigate } from 'react-router';
import { requireAuthMiddleware, sessionContext } from '~/auth/middleware';
import { clearSession, type UserRole } from '~/auth/session';
import { Badge, type BadgeTone } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import type { Route } from './+types/layout';

export const clientMiddleware = [requireAuthMiddleware];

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
  admin: [{ to: '/', label: 'Classes' }],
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
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <span>LeeTKOB</span>
            </Link>
            <nav aria-label="Primary" className="flex items-center gap-4 text-sm">
              {NAV_BY_ROLE[user.role].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Badge tone={ROLE_TONE[user.role]}>{ROLE_LABEL[user.role]}</Badge>
            <span className="hidden text-sm text-muted sm:inline">{user.email}</span>
            <Button variant="ghost" size="sm" onClick={() => void handleSignOut()}>
              <LogOut className="size-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet context={{ user }} />
      </main>
    </div>
  );
}
