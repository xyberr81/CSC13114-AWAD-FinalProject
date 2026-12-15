import { layout, route, type RouteConfigEntry } from '@react-router/dev/routes';

export const studentRoutes: RouteConfigEntry[] = [
  layout('routes/student/layout.tsx', [
    route('student/classes/:classId', 'routes/student/class.tsx'),
    route('student/labs/:labId', 'routes/student/lab.tsx'),
    route('student/submissions/:submissionId', 'routes/student/submission.tsx'),
  ]),
];
