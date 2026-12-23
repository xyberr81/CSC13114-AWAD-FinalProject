import { layout, route, type RouteConfigEntry } from '@react-router/dev/routes';

export const taRoutes: RouteConfigEntry[] = [
  layout('routes/ta/layout.tsx', [
    route('ta/classes/:classId', 'routes/ta/class.tsx'),
    route('ta/classes/:classId/labs/new', 'routes/ta/lab-new.tsx'),
    route('ta/labs/:labId', 'routes/ta/lab.tsx'),
    route('ta/submissions/:submissionId', 'routes/ta/submission-review.tsx'),
  ]),
];
