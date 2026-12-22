import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { parseEmailList } from '~/routes/ta/_components/class/enroll-student-dialog';
import TaClassPage from '~/routes/ta/class';
import { server } from '../setup';

function renderClassPage(initialEntry = '/ta/classes/10') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/', element: <div>Classes Home</div> },
      { path: '/ta/classes/:classId', element: <TaClassPage /> },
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

const CLASSES = http.get('*/v1/classes', () =>
  HttpResponse.json({ items: [{ id: 10, code: 'CSC13114', name: 'Algorithms' }] }),
);

const LABS = [
  {
    id: 1,
    title: 'Published old',
    deadline: '2020-01-01T00:00:00Z',
    publishedAt: '2020-01-05T00:00:00Z',
  },
  { id: 2, title: 'Closed pending', deadline: '2021-01-01T00:00:00Z', publishedAt: null },
  { id: 3, title: 'Open later', deadline: '2099-06-01T00:00:00Z', publishedAt: null },
  { id: 4, title: 'Closed ready', deadline: '2020-06-01T00:00:00Z', publishedAt: null },
  { id: 5, title: 'Open soon', deadline: '2098-01-01T00:00:00Z', publishedAt: null },
  {
    id: 6,
    title: 'Published new',
    deadline: '2022-01-01T00:00:00Z',
    publishedAt: '2022-01-05T00:00:00Z',
  },
];

function labHandlers(labs = LABS, pending: Record<number, number> = { 2: 3, 4: 0 }) {
  return [
    http.get('*/v1/classes/10/labs', () =>
      HttpResponse.json({
        items: labs.map(({ id, title, deadline }) => ({ id, title, deadline })),
      }),
    ),
    http.get('*/v1/labs/:labId/review-queue', ({ params }) =>
      HttpResponse.json({
        provisional: false,
        pending: pending[Number(params.labId)] ?? 0,
        total: 5,
        page: 1,
        pageSize: 1,
        items: [],
      }),
    ),
    http.get('*/v1/labs/:labId', ({ params }) => {
      const lab = labs.find((item) => item.id === Number(params.labId));
      return HttpResponse.json({ ...lab, classId: 10 });
    }),
  ];
}

describe('TaClassPage workspace', () => {
  it('shows Published from lab detail, review state, and sorts labs by urgency', async () => {
    server.use(CLASSES, ...labHandlers());
    renderClassPage();

    expect(await screen.findByText('3 to review')).toBeInTheDocument();
    expect(await screen.findByText('0 to review')).toBeInTheDocument();
    expect(screen.queryByText('Ready to publish')).not.toBeInTheDocument();
    expect(screen.getAllByText('Published')).toHaveLength(2);

    const titles = screen
      .getAllByRole('link')
      .map((link) => link.textContent)
      .filter((text) => text && LABS.some((lab) => lab.title === text));
    expect(titles).toEqual([
      'Open soon',
      'Open later',
      'Closed pending',
      'Closed ready',
      'Published new',
      'Published old',
    ]);

    expect(screen.getByText('6 labs · 2 open · 1 awaiting review')).toBeInTheDocument();
    expect(screen.getAllByText(/^due in /)).toHaveLength(2);
    expect(screen.queryByRole('columnheader', { name: 'ID' })).not.toBeInTheDocument();
  });

  it('says all labs are published when none remain', async () => {
    server.use(CLASSES, ...labHandlers(LABS.filter((lab) => lab.publishedAt)));
    renderClassPage();
    expect(await screen.findByText('All labs published')).toBeInTheDocument();
  });

  it('navigates when a row is clicked outside the title link', async () => {
    const user = userEvent.setup();
    server.use(CLASSES, ...labHandlers());
    renderClassPage();

    const link = await screen.findByRole('link', { name: 'Closed pending' });
    expect(link).toHaveAttribute('href', '/ta/labs/2');
    const row = link.closest('tr');
    expect(row).not.toBeNull();
    await user.click(within(row!).getByText('Closed'));
    expect(await screen.findByText('Lab Detail Landing')).toBeInTheDocument();
  });

  it('renders a not-found state for an unknown class', async () => {
    server.use(
      CLASSES,
      http.get('*/v1/classes/99/labs', () => HttpResponse.json({ items: [] })),
    );
    renderClassPage('/ta/classes/99');

    expect(await screen.findByText('Class not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to classes' })).toHaveAttribute('href', '/');
    expect(screen.queryByText('Class #99')).not.toBeInTheDocument();
  });
});

describe('EnrollStudentDialog', () => {
  it('parses pasted email lists', () => {
    expect(parseEmailList('a@x.io\nb@x.io, c@x.io;  A@x.io\n\n')).toEqual([
      'a@x.io',
      'b@x.io',
      'c@x.io',
    ]);
  });

  it('bulk-enrolls pasted emails sequentially and reports each result', async () => {
    const user = userEvent.setup();
    const received: string[] = [];
    server.use(
      CLASSES,
      http.get('*/v1/classes/10/labs', () => HttpResponse.json({ items: [] })),
      http.post('*/v1/classes/10/members', async ({ request }) => {
        const body = (await request.json()) as { email: string; role: string };
        received.push(body.email);
        if (body.email === 'ta@leetkob.local') {
          return HttpResponse.json(
            {
              type: 'https://leetkob.example/problems/user-not-eligible',
              title: 'User not eligible',
              status: 422,
              detail: 'Account is not a student.',
            },
            { status: 422, headers: { 'content-type': 'application/problem+json' } },
          );
        }
        return HttpResponse.json({
          classId: 10,
          user: { id: received.length, email: body.email, role: 'student' },
        });
      }),
    );
    renderClassPage();
    await screen.findByText('No labs yet');

    await user.click(screen.getByRole('button', { name: /Enroll student/i }));
    expect(screen.getByText("Use the student's account email.")).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Bulk paste' }));
    await user.click(screen.getByLabelText('Student emails'));
    await user.paste('s1@leetkob.local\nta@leetkob.local; s2@leetkob.local');
    await user.click(screen.getByRole('button', { name: 'Enroll 3 students' }));

    expect(await screen.findByText('2 enrolled · 1 failed')).toBeInTheDocument();
    expect(received).toEqual(['s1@leetkob.local', 'ta@leetkob.local', 's2@leetkob.local']);
    expect(screen.getByText('Account is not a student.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText('Student emails')).toHaveValue('ta@leetkob.local'),
    );
  });

  it('keeps a list of students enrolled this session after "Enroll another"', async () => {
    const user = userEvent.setup();
    server.use(
      CLASSES,
      http.get('*/v1/classes/10/labs', () => HttpResponse.json({ items: [] })),
      http.post('*/v1/classes/10/members', async ({ request }) => {
        const body = (await request.json()) as { email: string };
        return HttpResponse.json({
          classId: 10,
          user: { id: 1, email: body.email, role: 'student' },
        });
      }),
    );
    renderClassPage();
    await screen.findByText('No labs yet');

    await user.click(screen.getByRole('button', { name: /Enroll student/i }));
    await user.type(screen.getByLabelText('Student email'), 'one@leetkob.local');
    await user.click(screen.getByRole('button', { name: 'Enroll' }));
    await screen.findByText('Student enrolled');
    await user.click(screen.getByRole('button', { name: 'Enroll another' }));

    expect(screen.getByText('Enrolled this session (1)')).toBeInTheDocument();
    expect(screen.getByText('one@leetkob.local')).toBeInTheDocument();
  });
});
