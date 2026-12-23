import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import TaLabPage from '~/routes/ta/lab';
import TaSubmissionReviewPage from '~/routes/ta/submission-review';
import { server } from '../setup';

function renderTaFlow(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/ta/classes/:classId', element: <div>Class Landing</div> },
      { path: '/ta/labs/:labId', element: <TaLabPage /> },
      { path: '/ta/submissions/:submissionId', element: <TaSubmissionReviewPage /> },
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

describe('TaLabPage', () => {
  it('paginates review queue, opens submission by ID, and blocks publish when pending > 0', async () => {
    const user = userEvent.setup();

    server.use(
      http.get('*/v1/labs/50', () =>
        HttpResponse.json({
          id: 50,
          classId: 10,
          title: 'Lab 02 — Merge Sort',
          statement: 'Implement merge sort.',
          deadline: '2020-01-01T00:00:00Z',
          timeLimitMs: 1000,
          memoryLimitMb: 256,
          constraints: [{ code: 'NO_STD_SORT', text: 'Do not use std::sort', deduction: 3 }],
          publishedAt: null,
        }),
      ),
      http.get('*/v1/labs/50/review-queue', ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? '1');
        return HttpResponse.json({
          provisional: false,
          page,
          pageSize: 20,
          total: 25,
          pending: 2,
          items: [
            {
              submissionId: page === 1 ? 1001 : 1021,
              student: { id: 1, email: page === 1 ? 'a@leetkob.local' : 'b@leetkob.local' },
              submittedAt: '2020-01-01T00:00:00Z',
              constraint: { code: 'NO_STD_SORT', text: 'Do not use std::sort', deduction: 3 },
              verdict: 'violation',
              source: 'hard_rule',
              unsureReason: null,
              decision: null,
            },
          ],
        });
      }),
      http.get('*/v1/classes/10/members', () =>
        HttpResponse.json({
          items: [
            { id: 1, email: 'a@leetkob.local', role: 'student' },
            { id: 2, email: 'b@leetkob.local', role: 'student' },
          ],
        }),
      ),
      http.get('*/v1/submissions/99/review', () =>
        HttpResponse.json({
          submissionId: 99,
          labId: 50,
          student: { id: 2, email: 'direct@leetkob.local' },
          submittedAt: '2020-01-01T00:00:00Z',
          status: 'accepted',
          code: 'int main() { return 0; }',
          verdicts: [],
        }),
      ),
    );

    renderTaFlow('/ta/labs/50');

    expect(await screen.findByText('Lab 02 — Merge Sort')).toBeInTheDocument();
    expect(screen.getByText('#1001')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (25 total)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(await screen.findByText('#1021')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Publish marks/i }));
    expect(await screen.findByText('Publish is blocked')).toBeInTheDocument();
    expect(screen.getByText(/2 pending decisions remaining/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.type(screen.getByLabelText('Open submission by ID'), '99{Enter}');
    expect(await screen.findByText('#99')).toBeInTheDocument();
  });

  it('publishes marks when lab is closed and pending is zero', async () => {
    const user = userEvent.setup();
    let publishedAt: string | null = null;

    server.use(
      http.get('*/v1/labs/51', () =>
        HttpResponse.json({
          id: 51,
          classId: 10,
          title: 'Lab 03 — Graph BFS',
          statement: 'Run BFS.',
          deadline: '2020-01-01T00:00:00Z',
          timeLimitMs: 1000,
          memoryLimitMb: 256,
          constraints: [],
          publishedAt,
        }),
      ),
      http.get('*/v1/labs/51/review-queue', () =>
        HttpResponse.json({
          provisional: false,
          page: 1,
          pageSize: 20,
          total: 1,
          pending: 0,
          items: [],
        }),
      ),
      http.post('*/v1/labs/51/publish', () => {
        publishedAt = '2026-12-16T15:00:00Z';
        return HttpResponse.json({
          labId: 51,
          publishedAt,
          publishedBy: { id: 7, email: 'ta@leetkob.local' },
        });
      }),
    );

    renderTaFlow('/ta/labs/51');
    expect(await screen.findByText('Lab 03 — Graph BFS')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Publish marks/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm publish' }));

    await waitFor(() => {
      expect(screen.getAllByText(/Published/i).length).toBeGreaterThanOrEqual(1);
    });
  });
});

describe('TaLabPage publish refused', () => {
  it('§3.1 rule 2: says why when Publish is refused because a submission is still being judged', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/labs/52', () =>
        HttpResponse.json({
          id: 52,
          classId: 10,
          title: 'Lab 05 — Tries',
          statement: 'Build a trie.',
          deadline: '2020-01-01T00:00:00Z',
          timeLimitMs: 1000,
          memoryLimitMb: 256,
          constraints: [],
          publishedAt: null,
        }),
      ),
      http.get('*/v1/labs/52/review-queue', () =>
        HttpResponse.json({
          provisional: false,
          page: 1,
          pageSize: 20,
          total: 0,
          pending: 0,
          items: [],
        }),
      ),
      http.get('*/v1/classes/10/members', () => HttpResponse.json({ items: [] })),
      http.post('*/v1/labs/52/publish', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/review-pending',
            title: 'Review pending',
            status: 409,
            detail: 'A counted submission is still being judged.',
          },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );

    renderTaFlow('/ta/labs/52');
    expect(await screen.findByText('Lab 05 — Tries')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Publish marks/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/still being judged, Publish is refused/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Confirm publish' }));

    expect(
      await within(dialog).findByText('A counted submission is still being judged.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Published /)).not.toBeInTheDocument();
  });
});

describe('TaSubmissionReviewPage', () => {
  const sampleCode = [
    '#include <algorithm>',
    '#include <vector>',
    'int main() {',
    '  std::vector<int> a = {3, 1, 2};',
    '  std::sort(a.begin(), a.end());',
    '  return 0;',
    '}',
  ].join('\n');

  it('highlights evidence lines, submits pass decision, and validates & submits violation dialog', async () => {
    const user = userEvent.setup();
    const decisionsSent: { code: string; body: unknown }[] = [];

    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json({
          submissionId: 42,
          labId: 50,
          student: { id: 3, email: 's3@leetkob.local' },
          submittedAt: '2026-12-15T10:00:00Z',
          status: 'accepted',
          code: sampleCode,
          verdicts: [
            {
              constraint: { code: 'NO_STD_SORT', text: 'Do not call std::sort', deduction: 3 },
              verdict: 'violation',
              evidence: [{ line: 5, text: 'std::sort(a.begin(), a.end());' }],
              source: 'hard_rule',
              unsureReason: null,
              decision: null,
            },
            {
              constraint: { code: 'RECURSIVE', text: 'Must be recursive', deduction: 2 },
              verdict: 'unsure',
              evidence: [{ line: 3, text: 'int main() {' }],
              source: 'model',
              unsureReason: 'model_unsure',
              decision: null,
            },
          ],
        }),
      ),
      http.get('*/v1/labs/50', () =>
        HttpResponse.json({
          id: 50,
          classId: 10,
          title: 'Lab 02 — Merge Sort',
          deadline: '2020-01-01T00:00:00Z',
          publishedAt: null,
        }),
      ),
      http.get('*/v1/labs/50/review-queue', () =>
        HttpResponse.json({
          provisional: false,
          page: 1,
          pageSize: 100,
          total: 1,
          pending: 2,
          items: [{ submissionId: 42 }],
        }),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', async ({ params, request }) => {
        const body = await request.json();
        decisionsSent.push({ code: String(params.code), body });
        return HttpResponse.json({
          constraint: { code: String(params.code) },
          decision: { verdict: (body as { verdict: string }).verdict },
        });
      }),
    );

    renderTaFlow('/ta/submissions/42');

    expect(await screen.findByText('#42')).toBeInTheDocument();
    expect(await screen.findByText('1 / 1 in queue')).toBeInTheDocument();
    expect(screen.getByText(/Model uncertain/i)).toBeInTheDocument();

    const overruleButtons = screen.getAllByRole('button', { name: 'Overrule to pass' });
    await user.click(overruleButtons[1]!);

    await waitFor(() => {
      expect(decisionsSent).toContainEqual({
        code: 'RECURSIVE',
        body: { verdict: 'pass' },
      });
    });

    await user.click(screen.getByRole('button', { name: 'Confirm violation' }));
    const dialog = await screen.findByRole('dialog');
    const linesInput = within(dialog).getByLabelText('Evidence line numbers');
    expect(linesInput).toHaveValue('5');

    await user.clear(linesInput);
    await user.type(linesInput, '99');
    await user.click(within(dialog).getByRole('button', { name: 'Save violation' }));
    expect(await within(dialog).findByText(/out of range/i)).toBeInTheDocument();

    await user.clear(linesInput);
    await user.type(linesInput, '5, 6');
    await user.click(within(dialog).getByRole('button', { name: 'Save violation' }));

    await waitFor(() => {
      expect(decisionsSent).toContainEqual({
        code: 'NO_STD_SORT',
        body: { verdict: 'violation', lines: [5, 6] },
      });
    });
  });

  it('locks decisions when the lab is published', async () => {
    server.use(
      http.get('*/v1/submissions/43/review', () =>
        HttpResponse.json({
          submissionId: 43,
          labId: 60,
          student: { id: 4, email: 's4@leetkob.local' },
          submittedAt: '2026-12-15T10:00:00Z',
          status: 'accepted',
          code: sampleCode,
          verdicts: [
            {
              constraint: { code: 'NO_STD_SORT', text: 'Do not call std::sort', deduction: 3 },
              verdict: 'violation',
              evidence: [{ line: 5, text: 'std::sort(a.begin(), a.end());' }],
              source: 'hard_rule',
              unsureReason: null,
              decision: {
                verdict: 'violation',
                evidence: [{ line: 5, text: 'std::sort(a.begin(), a.end());' }],
                by: { id: 7, email: 'ta@leetkob.local' },
                at: '2026-12-15T11:00:00Z',
              },
            },
          ],
        }),
      ),
      http.get('*/v1/labs/60', () =>
        HttpResponse.json({
          id: 60,
          classId: 10,
          title: 'Lab 01 — Published',
          deadline: '2020-01-01T00:00:00Z',
          publishedAt: '2026-12-15T12:00:00Z',
        }),
      ),
      http.get('*/v1/labs/60/review-queue', () =>
        HttpResponse.json({
          provisional: false,
          page: 1,
          pageSize: 100,
          total: 0,
          pending: 0,
          items: [],
        }),
      ),
    );

    renderTaFlow('/ta/submissions/43');

    expect(await screen.findByText('Marks published — decisions are locked.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm violation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Overrule to pass' })).not.toBeInTheDocument();
  });
});
