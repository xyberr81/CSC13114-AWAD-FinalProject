import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';
import { adminRoutes } from './routes/admin/routes';
import { studentRoutes } from './routes/student/routes';
import { taRoutes } from './routes/ta/routes';

export default [
  route('login', 'routes/auth/login.tsx'),
  layout('routes/app/layout.tsx', [
    index('routes/app/classes.tsx'),
    ...adminRoutes,
    ...taRoutes,
    ...studentRoutes,
  ]),
] satisfies RouteConfig;
