import { Outlet, useOutletContext } from 'react-router';
import { requireRole } from '~/auth/middleware';
import type { SessionUser } from '~/auth/session';

export const clientMiddleware = [requireRole(['admin'])];

export default function AdminLayout() {
  const ctx = useOutletContext<{ user: SessionUser }>();
  return <Outlet context={ctx} />;
}
