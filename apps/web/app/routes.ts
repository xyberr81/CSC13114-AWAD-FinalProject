import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  route('login', 'routes/auth/login.tsx'),
  layout('routes/app/layout.tsx', [index('routes/app/classes.tsx')]),
] satisfies RouteConfig;
