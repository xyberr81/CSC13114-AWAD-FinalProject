import { layout, route, type RouteConfigEntry } from '@react-router/dev/routes';

export const adminRoutes: RouteConfigEntry[] = [
  layout('routes/admin/layout.tsx', [
    route('admin/classes', 'routes/admin/classes.tsx'),
    route('admin/users', 'routes/admin/users.tsx'),
  ]),
];
