import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import TaLabPage from '~/routes/ta/lab';
import type { ReviewQueueItem } from '~/routes/ta/_components/shared/queue-loader';
import { server } from '../setup';

function renderLab(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/ta/labs/:labId', element: <TaLabPage /> },
      { path: '/ta/submissions/:submissionId', element: <div>Submission page</div> },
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

const constraints = [
  { code: 'NO_STD_SORT', text: 'Do not use std::sort', deduction: 3 },
  { code: 'RECURSIVE', text: 'Must be recursive', deduction: 2 },
];

const queueItems: ReviewQueueItem[] = [
  {
    submissionId: 2001,
    student: { id: 1, email: 'alice@leetkob.local' },
    submittedAt: '2020-01-01T00:00:00Z',
    constraint: constraints[0],
    verdict: 'violation',
    evidence: [
      { line: 12, text: 'std::sort(a.begin(), a.end());' },
      { line: 14, text: 'std::sort(b.begin(), b.end());' },
    ],
    source: 'hard_rule',
    unsureReason: null,
    decision: {
      verdict: 'pass',
      evidence: [],
      by: { id: 7, email: 'ta@leetkob.local' },
      at: '2020-01-01T01:00:00Z',
    },
  },
  {
    submissionId: 2002,
    student: { id: 2, email: 'bob@leetkob.local' },
    submittedAt: '2020-01-01T00:00:00Z',
    constraint: constraints[1],
    verdict: 'unsure',
    evidence: [],
    source: 'model',
    unsureReason: 'model_unsure',
    decision: null,
  },
  {
    submissionId: 2003,
    student: { id: 3, email: 'carol@leetkob.local' },
    submittedAt: '2020-01-01T00:00:00Z',
    constraint: constraints[0],
    verdict: 'pass',
    evidence: [],
    source: 'model',
    unsureReason: null,
    decision: null,
  },
];

function mockLab(
  labId: number,
  items: ReviewQueueItem[],
  publishedAt: string | null = null,
  extraStudents: Array<{ id: number; email: string }> = [],
) {
  const pending = items.filter((item) => !item.decision).length;
  const students = new Map<number, string>();
  for (const item of items) {
    if (item.student?.id != null) students.set(item.student.id, item.student.email ?? '');
  }
  for (const student of extraStudents) students.set(student.id, student.email);
  server.use(
    http.get('*/v1/classes/10/members', () =>
      HttpResponse.json({
        items: [
          { id: 7, email: 'ta@leetkob.local', role: 'ta' },
          ...[...students].map(([id, email]) => ({ id, email, role: 'student' })),
        ],
      }),
    ),
    http.get(`*/v1/labs/${labId}`, () =>
      HttpResponse.json({
        id: labId,
        classId: 10,
        title: 'Lab 04 — Heaps',
        statement: 'Build a heap.',
        deadline: '2020-01-01T00:00:00Z',
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        constraints,
        publishedAt,
      }),
    ),
    http.get(`*/v1/labs/${labId}/review-queue`, ({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      return HttpResponse.json({
        provisional: false,
        page,
        pageSize,
        total: items.length,
        pending,
        items: items.slice((page - 1) * pageSize, page * pageSize),
      });
    }),
  );
}

describe('TaLabPage overview', () => {
  it('shows progress and gate-aware header actions', async () => {
    mockLab(70, queueItems);
    renderLab('/ta/labs/70');

    expect(await screen.findByText(/1 of 3 decided · 2 pending/)).toBeInTheDocument();
    expect(screen.getByText(/closed .* ago · /)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Review next pending/ })).toHaveAttribute(
      'href',
      '/ta/submissions/2002',
    );
    expect(screen.getByText('2 decisions pending')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Publish marks/ })).toHaveAccessibleDescription(
      '2 decisions pending',
    );
  });

  it('renders verdict, reason, evidence, decider, and flags TA overrides', async () => {
    mockLab(71, queueItems);
    renderLab('/ta/labs/71');

    const overriddenRow = (await screen.findByRole('link', { name: '#2001' })).closest('tr')!;
    expect(overriddenRow).toHaveAttribute('data-overridden');
    expect(within(overriddenRow).getByText('Violation', { selector: 'td' })).toBeInTheDocument();
    expect(within(overriddenRow).getByText('Pass')).toBeInTheDocument();
    expect(within(overriddenRow).getByText('L12, L14')).toBeInTheDocument();
    expect(within(overriddenRow).getByText('ta@leetkob.local')).toBeInTheDocument();

    const unsureRow = screen.getByRole('link', { name: '#2002' }).closest('tr')!;
    expect(unsureRow).not.toHaveAttribute('data-overridden');
    expect(within(unsureRow).getByText('Unsure · Model uncertain')).toBeInTheDocument();
    expect(within(unsureRow).getByText('Pending')).toBeInTheDocument();

    const sampledRow = screen.getByRole('link', { name: '#2003' }).closest('tr')!;
    expect(within(sampledRow).getByText('Sampled pass')).toBeInTheDocument();
  });

  it('keeps filters in the URL and restores them after visiting a submission', async () => {
    const user = userEvent.setup();
    mockLab(72, queueItems);
    const { router } = renderLab('/ta/labs/72');

    expect(await screen.findByRole('link', { name: '#2001' })).toBeInTheDocument();
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pending' }));
    expect(await screen.findByText('Showing 2 of 3')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '#2001' })).not.toBeInTheDocument();
    expect(router.state.location.search).toContain('status=pending');

    await user.click(screen.getByRole('combobox', { name: 'Constraint' }));
    await user.click(await screen.findByRole('option', { name: 'RECURSIVE' }));
    expect(await screen.findByText('Showing 1 of 3')).toBeInTheDocument();
    expect(router.state.location.search).toContain('constraint=RECURSIVE');

    await user.click(screen.getByRole('link', { name: '#2002' }));
    expect(await screen.findByText('Submission page')).toBeInTheDocument();

    await router.navigate(-1);
    expect(await screen.findByText('Showing 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Pending' })).toBeChecked();
    expect(screen.getByRole('link', { name: '#2002' })).toBeInTheDocument();
  });

  it('filters by student email and opens a submission by #id', async () => {
    const user = userEvent.setup();
    mockLab(73, queueItems);
    const { router } = renderLab('/ta/labs/73?verdict=violation');

    expect(await screen.findByText('Showing 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '#2001' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Checker verdict' }));
    await user.click(await screen.findByRole('option', { name: 'All verdicts' }));
    expect(await screen.findByText('Showing 3 of 3')).toBeInTheDocument();

    const search = screen.getByLabelText('Open submission by ID');
    await user.type(search, 'carol');
    expect(await screen.findByText('Showing 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '#2003' })).toBeInTheDocument();
    expect(router.state.location.search).toContain('q=carol');

    await user.clear(search);
    await user.type(search, '#2002{Enter}');
    expect(await screen.findByText('Submission page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ta/submissions/2002');
  });

  it('filters digit-prefixed student emails without navigating on Enter', async () => {
    const user = userEvent.setup();
    mockLab(76, [
      ...queueItems,
      {
        submissionId: 2004,
        student: { id: 4, email: '23120001@student.hcmus.edu.vn' },
        submittedAt: '2020-01-01T00:00:00Z',
        constraint: constraints[0],
        verdict: 'violation',
        evidence: [],
        source: 'hard_rule',
        unsureReason: null,
        decision: null,
      },
    ]);
    const { router } = renderLab('/ta/labs/76');

    expect(await screen.findByRole('link', { name: '#2004' })).toBeInTheDocument();
    const search = screen.getByLabelText('Open submission by ID');
    await user.type(search, '23120001{Enter}');

    expect(await screen.findByText('Showing 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '#2004' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ta/labs/76');
  });

  it('does not open a submission for digits that match a student of the class outside the queue', async () => {
    const user = userEvent.setup();
    // 23120009 has no queued verdict (say, a compile error), so only the class list knows them.
    mockLab(77, queueItems, null, [{ id: 9, email: '23120009@student.hcmus.edu.vn' }]);
    const { router } = renderLab('/ta/labs/77');

    expect(await screen.findByRole('link', { name: '#2001' })).toBeInTheDocument();
    const search = screen.getByLabelText('Open submission by ID');
    await user.type(search, '23120009{Enter}');

    expect(await screen.findByText('Showing 0 of 3')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ta/labs/77');
  });

  it('opens a submission for bare digits that match no student email', async () => {
    const user = userEvent.setup();
    mockLab(78, queueItems);
    const { router } = renderLab('/ta/labs/78');

    expect(await screen.findByRole('link', { name: '#2001' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Open submission by ID'), '2002{Enter}');

    expect(await screen.findByText('Submission page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ta/submissions/2002');
  });

  it('navigates when a row is clicked outside its link', async () => {
    const user = userEvent.setup();
    mockLab(74, queueItems);
    const { router } = renderLab('/ta/labs/74');

    await user.click(await screen.findByText('bob@leetkob.local'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ta/submissions/2002'));
  });

  it('makes publish primary when ready and lists irreversible consequences', async () => {
    const user = userEvent.setup();
    const decided = queueItems.map((item) => ({
      ...item,
      decision: {
        verdict: item.verdict === 'pass' ? 'pass' : 'violation',
        evidence: [],
        by: { id: 7, email: 'ta@leetkob.local' },
        at: '2020-01-01T01:00:00Z',
      },
    }));
    mockLab(75, decided);
    renderLab('/ta/labs/75');

    expect(await screen.findByText(/3 of 3 decided · 0 pending/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Review next pending/ })).not.toBeInTheDocument();
    const publish = screen.getByRole('button', { name: 'Publish marks' });
    expect(publish).not.toHaveAccessibleDescription();
    expect(publish.querySelector('svg')).toBeNull();

    await user.click(publish);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('3 submissions · 2 deductions applied')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Students will see their final score and applied deductions.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('All TA decisions will be locked.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Publishing cannot be undone (there is no unpublish).'),
    ).toBeInTheDocument();
  });
});
