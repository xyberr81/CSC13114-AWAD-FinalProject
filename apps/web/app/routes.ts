import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  route('login', 'routes/login.tsx'),
  layout('routes/_app.tsx', [index('routes/_app._index.tsx')]),
] satisfies RouteConfig;
