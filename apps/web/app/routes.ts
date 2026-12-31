import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';
import { adminRoutes } from './routes/admin/routes';
import { studentRoutes } from './routes/student/routes';
import { taRoutes } from './routes/ta/routes';

export default [
  route('login', 'routes/auth/login.tsx'),
  // MOCK: design-review pages, for `npm run dev:web` only. A build does not have them.
  ...(import.meta.env.DEV
    ? [
        route('mock', 'routes/mock/layout.tsx', [
          index('routes/mock/index.tsx'),
          route('lab', 'routes/mock/lab.tsx'),
          route('review', 'routes/mock/review.tsx'),
          route('student', 'routes/mock/student.tsx'),
          route('states', 'routes/mock/states.tsx'),
        ]),
      ]
    : []),
  layout('routes/app/layout.tsx', [
    index('routes/app/classes.tsx'),
    route('password', 'routes/app/password.tsx'),
    ...adminRoutes,
    ...taRoutes,
    ...studentRoutes,
  ]),
] satisfies RouteConfig;
