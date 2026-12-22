import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { HttpResponse } from 'msw';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import { writeSession } from '~/auth/session';

export const STUDENT_ID = 31;
export const HOUR = 3_600_000;
export const future = (ms = 48 * HOUR) => new Date(Date.now() + ms).toISOString();
export const past = (ms = 48 * HOUR) => new Date(Date.now() - ms).toISOString();

export function signInStudent() {
  writeSession({
    token: 'student-token',
    expiresAt: future(),
    user: { id: STUDENT_ID, email: 'sv1@example.test', role: 'student' },
  });
}

export function problem(status: number, slug: string, title: string, detail: string) {
  return HttpResponse.json(
    { type: `https://leetkob.example/problems/${slug}`, title, status, detail },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

function SubmissionStub() {
  return <div>Submission page {useParams().submissionId}</div>;
}

export function renderAt(path: string, pattern: string, element: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: pattern, element },
      { path: '/student/submissions/:submissionId', element: <SubmissionStub /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

export function labBody(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    classId: 2,
    title: 'Sorting with merge sort',
    statement: 'Read n integers and print them in ascending order.',
    deadline: future(),
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    constraints: [{ code: 'C1', text: 'Do not call std::sort.', deduction: 3 }],
    reviewNotice: 'Your code will be reviewed by hard rules and by a model.',
    publishedAt: null,
    ...overrides,
  };
}
