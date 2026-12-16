import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import TaClassPage from '~/routes/ta/class';
import TaLabNewPage from '~/routes/ta/lab-new';
import { server } from './setup';

function renderTaRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', element: <div>Classes Home</div> },
      { path: '/ta/classes/:classId', element: <TaClassPage /> },
      { path: '/ta/classes/:classId/labs/new', element: <TaLabNewPage /> },
      { path: '/ta/labs/:labId', element: <div>Lab Detail Landing</div> },
    ],
    { initialEntries: [initialEntry] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return { router };
}

describe('TaClassPage', () => {
  it('renders class labs and enrolls a student', async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    server.use(
      http.get('*/v1/classes', () =>
        HttpResponse.json({
          items: [{ id: 10, code: 'CSC13114', name: 'Algorithms & Data Structures' }],
        }),
      ),
      http.get('*/v1/classes/10/labs', () =>
        HttpResponse.json({
          items: [
            { id: 101, title: 'Lab 01 — Sorting', deadline: '2099-12-20T23:59:00Z' },
            { id: 102, title: 'Lab 00 — Warmup', deadline: '2020-01-01T00:00:00Z' },
          ],
        }),
      ),
      http.post('*/v1/classes/10/members', async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json({
          classId: 10,
          user: { id: 55, email: 'student1@leetkob.local', role: 'student' },
        });
      }),
    );

    renderTaRoute('/ta/classes/10');

    expect(await screen.findByText('Algorithms & Data Structures')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lab 01 — Sorting' })).toHaveAttribute(
      'href',
      '/ta/labs/101',
    );
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Enroll student/i }));
    await user.type(screen.getByLabelText('Student email'), 'student1@leetkob.local');
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    expect(await screen.findByText('Student enrolled')).toBeInTheDocument();
    expect(capturedBody).toEqual({ email: 'student1@leetkob.local', role: 'student' });
  });

  it('surfaces 422 user-not-eligible when enrolling an ineligible user', async () => {
    const user = userEvent.setup();

    server.use(
      http.get('*/v1/classes', () =>
        HttpResponse.json({
          items: [{ id: 10, code: 'CSC13114', name: 'Algorithms & Data Structures' }],
        }),
      ),
      http.get('*/v1/classes/10/labs', () => HttpResponse.json({ items: [] })),
      http.post('*/v1/classes/10/members', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/user-not-eligible',
            title: 'User not eligible',
            status: 422,
            detail: 'Account is not a student.',
            errors: [{ pointer: '/email', detail: 'Must belong to a student account.' }],
          },
          { status: 422, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );

    renderTaRoute('/ta/classes/10');
    await screen.findByText('No labs yet');

    await user.click(screen.getByRole('button', { name: /Enroll student/i }));
    await user.type(screen.getByLabelText('Student email'), 'admin@leetkob.local');
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('User not eligible');
    expect(alert).toHaveTextContent('Account is not a student.');
    expect(screen.getByText('Must belong to a student account.')).toBeInTheDocument();
  });
});

describe('TaLabNewPage', () => {
  it('adds constraint and test rows, submits RFC 3339 payload, and navigates on 201', async () => {
    const user = userEvent.setup();
    const submitted: { payload: Record<string, unknown> | null } = { payload: null };

    server.use(
      http.post('*/v1/classes/10/labs', async ({ request }) => {
        submitted.payload = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { id: 205, classId: 10, title: 'Lab 02 — Merge Sort' },
          { status: 201 },
        );
      }),
    );

    renderTaRoute('/ta/classes/10/labs/new');

    await user.type(screen.getByLabelText('Title'), 'Lab 02 — Merge Sort');
    await user.type(screen.getByLabelText('Problem statement'), 'Sort an array using merge sort.');
    await user.type(screen.getByLabelText('Deadline'), '2026-12-20T23:59');

    await user.click(screen.getByRole('button', { name: /Add constraint/i }));
    const codeInputs = screen.getAllByLabelText('Code');
    const descInputs = screen.getAllByLabelText('Description');
    await user.type(codeInputs[0]!, 'NO_STD_SORT');
    await user.type(descInputs[0]!, 'Do not call std::sort.');
    await user.type(codeInputs[1]!, 'NO_GLOBALS');
    await user.type(descInputs[1]!, 'No mutable global arrays.');

    await user.click(screen.getByRole('button', { name: /Add test case/i }));
    await user.type(screen.getByLabelText('Input #1'), '3\n3 1 2');
    await user.type(screen.getByLabelText('Expected output #1'), '1 2 3');
    await user.type(screen.getByLabelText('Input #2'), '1\n7');
    await user.type(screen.getByLabelText('Expected output #2'), '7');

    await user.click(screen.getByRole('button', { name: 'Create lab' }));

    await waitFor(() => {
      expect(screen.getByText('Lab Detail Landing')).toBeInTheDocument();
    });

    expect(submitted.payload).toMatchObject({
      title: 'Lab 02 — Merge Sort',
      statement: 'Sort an array using merge sort.',
      timeLimitMs: 1000,
      memoryLimitMb: 256,
      constraints: [
        { code: 'NO_STD_SORT', text: 'Do not call std::sort.', deduction: 2 },
        { code: 'NO_GLOBALS', text: 'No mutable global arrays.', deduction: 1 },
      ],
      tests: [
        { input: '3\n3 1 2', expectedOutput: '1 2 3' },
        { input: '1\n7', expectedOutput: '7' },
      ],
    });
    expect(String(submitted.payload?.deadline)).toMatch(/^2026-12-20T23:59:00[+-]\d{2}:\d{2}$/);
  });

  it('surfaces duplicate constraint code validation errors on the matching field', async () => {
    const user = userEvent.setup();

    server.use(
      http.post('*/v1/classes/10/labs', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/validation-error',
            title: 'Validation failed',
            status: 400,
            detail: 'One or more fields are invalid.',
            errors: [{ pointer: '/constraints/1/code', detail: 'Duplicate constraint code.' }],
          },
          { status: 400, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );

    renderTaRoute('/ta/classes/10/labs/new');

    await user.type(screen.getByLabelText('Title'), 'Lab 03');
    await user.type(screen.getByLabelText('Problem statement'), 'Solve it.');
    await user.type(screen.getByLabelText('Deadline'), '2026-12-20T23:59');
    await user.click(screen.getByRole('button', { name: /Add constraint/i }));

    const codeInputs = screen.getAllByLabelText('Code');
    await user.type(codeInputs[0]!, 'DUP');
    await user.type(codeInputs[1]!, 'DUP');

    await user.click(screen.getByRole('button', { name: 'Create lab' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Validation failed');
    expect(screen.getAllByText('Duplicate constraint code.').length).toBeGreaterThanOrEqual(1);
  });
});
