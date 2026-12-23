import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import TaLabPage from '~/routes/ta/lab';
import {
  APPEAL_RESPONSE_MAX,
  appealResponseLength,
  computeAppealScoreChange,
  validateAppealResponse,
  type TaAppealItem,
} from '~/routes/ta/_components/lab/appeals';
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
  { code: 'C1', text: 'Do not call std::sort.', deduction: 3 },
  { code: 'C2', text: 'Must be recursive.', deduction: 2 },
];

function makeInitialAppeals(): TaAppealItem[] {
  return [
    {
      id: 11,
      submissionId: 401,
      student: { id: 101, email: 'alice@leetkob.local' },
      constraint: constraints[0],
      reason: 'Line 12 is inside a block comment that the compiler ignores.',
      status: 'pending',
      createdAt: '2026-12-03T08:00:00.000Z',
      response: null,
      decidedAt: null,
      decidedBy: null,
    },
    {
      id: 12,
      submissionId: 402,
      student: { id: 102, email: 'bob@leetkob.local' },
      constraint: constraints[1],
      reason: 'My helper function calls itself on line 24.',
      status: 'pending',
      createdAt: '2026-12-03T08:15:00.000Z',
      response: null,
      decidedAt: null,
      decidedBy: null,
    },
    {
      id: 13,
      submissionId: 403,
      student: { id: 103, email: 'carol@leetkob.local' },
      constraint: constraints[0],
      reason: 'The identifier sort_count is a variable, not std::sort.',
      status: 'accepted',
      createdAt: '2026-12-03T07:00:00.000Z',
      response: 'Verified: line 19 is a local variable named sort_count.',
      decidedAt: '2026-12-03T09:00:00.000Z',
      decidedBy: { id: 7, email: 'ta@leetkob.local' },
    },
    {
      id: 14,
      submissionId: 404,
      student: { id: 104, email: 'dave@leetkob.local' },
      constraint: constraints[0],
      reason: 'I only sorted a temporary array of size 3.',
      status: 'rejected',
      createdAt: '2026-12-03T07:30:00.000Z',
      response: 'The constraint forbids any call to std::sort regardless of size.',
      decidedAt: '2026-12-03T09:15:00.000Z',
      decidedBy: { id: 8, email: 'ta2@leetkob.local' },
    },
  ];
}

function mockLabWithAppeals(
  labId: number,
  appealsRef: { current: TaAppealItem[] },
  options: {
    publishedAt?: string | null;
    pageSize?: number;
    onAppealsRequest?: (url: URL) => void;
  } = {},
) {
  const { publishedAt = '2026-12-01T12:00:00.000Z', pageSize: defaultPageSize = 20 } = options;

  server.use(
    http.get(`*/v1/labs/${labId}`, () =>
      HttpResponse.json({
        id: labId,
        classId: 10,
        title: 'Lab 05 — Sorting',
        statement: 'Implement merge sort.',
        deadline: '2026-12-01T10:00:00.000Z',
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        constraints,
        publishedAt,
      }),
    ),
    http.get(`*/v1/labs/${labId}/review-queue`, () =>
      HttpResponse.json({
        provisional: false,
        page: 1,
        pageSize: 20,
        total: 0,
        pending: 0,
        items: [],
      }),
    ),
    http.get('*/v1/submissions/:submissionId/review', ({ params }) =>
      HttpResponse.json({
        submissionId: Number(params.submissionId),
        labId,
        student: { id: 1, email: 'alice@leetkob.local' },
        submittedAt: '2026-12-01T10:00:00.000Z',
        status: 'accepted',
        code: 'int main() { return 0; }\n',
        verdicts: [],
      }),
    ),
    http.get(`*/v1/labs/${labId}/appeals`, ({ request }) => {
      const url = new URL(request.url);
      options.onAppealsRequest?.(url);
      const status = url.searchParams.get('status');
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Math.min(Number(url.searchParams.get('pageSize') ?? '20'), defaultPageSize);
      const all = appealsRef.current;
      const pending = all.filter((a) => a.status === 'pending').length;
      const filtered = status ? all.filter((a) => a.status === status) : all;
      const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
      return HttpResponse.json({
        items: slice,
        page,
        pageSize,
        total: filtered.length,
        pending,
      });
    }),
  );
}

describe('appealResponseLength and validateAppealResponse', () => {
  it('counts Unicode code points after trimming whitespace', () => {
    expect(appealResponseLength('   ')).toBe(0);
    expect(appealResponseLength('  😀  ')).toBe(1);
    expect(appealResponseLength('ok 😀')).toBe(4);
    expect(validateAppealResponse('   \t\n ')).toMatch(/Enter a reason/i);
    expect(validateAppealResponse('😀')).toBeNull();
    expect(validateAppealResponse('😀'.repeat(APPEAL_RESPONSE_MAX))).toBeNull();
    expect(validateAppealResponse('😀'.repeat(APPEAL_RESPONSE_MAX + 1))).toMatch(/2,000/);
  });

  it('computes score changes with 0 floor and prior accepted appeals', () => {
    const verdicts = [
      { constraint: { code: 'C1', deduction: 6 }, verdict: 'violation', decision: null },
      { constraint: { code: 'C2', deduction: 6 }, verdict: 'violation', decision: null },
    ];
    expect(computeAppealScoreChange(verdicts, new Set(), 'C1')).toEqual({ before: 0, after: 4 });
    expect(computeAppealScoreChange(verdicts, new Set(['C2']), 'C1')).toEqual({
      before: 4,
      after: 10,
    });
  });
});

describe('TaLabPage appeals tab', () => {
  it('shows pending appeals badge when published, lists appeals, filters by status, and links to submissions', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };
    const seenStatuses: (string | null)[] = [];

    mockLabWithAppeals(80, appealsRef, {
      onAppealsRequest: (url) => seenStatuses.push(url.searchParams.get('status')),
    });

    const { router } = renderLab('/ta/labs/80');

    const appealsTab = await screen.findByRole('tab', { name: /Appeals/i });
    expect(await within(appealsTab).findByText('2')).toBeInTheDocument();

    await user.click(appealsTab);
    expect(router.state.location.search).toContain('tab=appeals');

    const aliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    expect(within(aliceCard).getByText('alice@leetkob.local')).toBeInTheDocument();
    expect(within(aliceCard).getByRole('link', { name: /Submission #401/ })).toHaveAttribute(
      'href',
      '/ta/submissions/401?constraint=C1',
    );
    expect(within(aliceCard).getByText('C1')).toBeInTheDocument();
    expect(within(aliceCard).getByText('-3')).toBeInTheDocument();
    expect(within(aliceCard).getByText('Pending')).toBeInTheDocument();
    expect(
      within(aliceCard).getByText('Line 12 is inside a block comment that the compiler ignores.'),
    ).toBeInTheDocument();

    const carolCard = screen.getByRole('article', {
      name: /Appeal #13 by carol@leetkob.local/i,
    });
    expect(within(carolCard).getByText('Accepted')).toBeInTheDocument();
    expect(
      within(carolCard).getByText('Verified: line 19 is a local variable named sort_count.'),
    ).toBeInTheDocument();
    expect(within(carolCard).getByText(/ta@leetkob.local/)).toBeInTheDocument();
    expect(
      within(carolCard).queryByRole('button', { name: 'Review & decide' }),
    ).not.toBeInTheDocument();
    expect(within(carolCard).getByRole('button', { name: 'Inspect code' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pending' }));
    await waitFor(() => expect(router.state.location.search).toContain('appealStatus=pending'));
    expect(await screen.findByText('2 appeals · 2 pending')).toBeInTheDocument();
    expect(screen.queryByText('carol@leetkob.local')).not.toBeInTheDocument();
    expect(seenStatuses).toContain('pending');

    await user.click(screen.getByRole('radio', { name: 'Accepted' }));
    await waitFor(() => expect(router.state.location.search).toContain('appealStatus=accepted'));
    expect(await screen.findByText('1 appeal · 2 pending')).toBeInTheDocument();
    expect(screen.getByText('carol@leetkob.local')).toBeInTheDocument();
    expect(screen.queryByText('alice@leetkob.local')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Rejected' }));
    await waitFor(() => expect(router.state.location.search).toContain('appealStatus=rejected'));
    expect(await screen.findByText('dave@leetkob.local')).toBeInTheDocument();
    expect(screen.getByText(/ta2@leetkob.local/)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Submission #404/ }));
    expect(await screen.findByText('Submission page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ta/submissions/404');
  });

  it('shows empty states for unpublished labs, published labs with no appeals, and empty filters', async () => {
    const user = userEvent.setup();
    const emptyAppeals = { current: [] as TaAppealItem[] };

    mockLabWithAppeals(81, emptyAppeals, { publishedAt: null });
    renderLab('/ta/labs/81?tab=appeals');

    expect(await screen.findByText('No appeals yet')).toBeInTheDocument();
    expect(
      screen.getByText('Students can submit appeals for 7 days after marks are published.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pending' }));
    expect(await screen.findByText('No matching appeals')).toBeInTheDocument();
  });

  it('paginates appeals and syncs appealPage with URL search params', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };
    mockLabWithAppeals(82, appealsRef, { pageSize: 2 });

    const { router } = renderLab('/ta/labs/82?tab=appeals');

    expect(await screen.findByText('Page 1 of 2 (4 total)')).toBeInTheDocument();
    expect(screen.getByText('alice@leetkob.local')).toBeInTheDocument();
    expect(screen.queryByText('carol@leetkob.local')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(await screen.findByText('Page 2 of 2 (4 total)')).toBeInTheDocument();
    expect(screen.getByText('carol@leetkob.local')).toBeInTheDocument();
    expect(router.state.location.search).toContain('appealPage=2');

    await user.click(screen.getByRole('button', { name: /Previous/i }));
    expect(await screen.findByText('Page 1 of 2 (4 total)')).toBeInTheDocument();
    expect(router.state.location.search).not.toContain('appealPage=');
  });

  it('goes back to the last page that has appeals after deciding the only one on the last page', async () => {
    const user = userEvent.setup();
    const appealsRef = {
      current: [
        ...makeInitialAppeals(),
        {
          id: 15,
          submissionId: 405,
          student: { id: 105, email: 'erin@leetkob.local' },
          constraint: constraints[1],
          reason: 'The recursion is in the helper on line 30.',
          status: 'pending',
          createdAt: '2026-12-03T08:30:00.000Z',
          response: null,
          decidedAt: null,
          decidedBy: null,
        } satisfies TaAppealItem,
      ],
    };
    mockLabWithAppeals(89, appealsRef, { pageSize: 2 });
    server.use(
      http.put('*/v1/appeals/15/decision', async ({ request }) => {
        const body = (await request.json()) as { status: 'rejected'; response: string };
        const updated: TaAppealItem = {
          ...appealsRef.current[4]!,
          status: body.status,
          response: body.response,
          decidedAt: '2026-12-03T10:30:00.000Z',
          decidedBy: { id: 7, email: 'ta@leetkob.local' },
        };
        appealsRef.current = appealsRef.current.map((a) => (a.id === 15 ? updated : a));
        return HttpResponse.json(updated);
      }),
    );

    const { router } = renderLab('/ta/labs/89?tab=appeals&appealStatus=pending&appealPage=2');

    expect(await screen.findByText('Page 2 of 2 (3 total)')).toBeInTheDocument();
    const erinCard = await screen.findByRole('article', {
      name: /Appeal #15 by erin@leetkob.local/i,
    });
    await user.click(within(erinCard).getByRole('button', { name: 'Review & decide' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Reject' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Reason for rejecting' }),
      'Line 30 is a loop.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Reject appeal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(
      await screen.findByRole('article', { name: /Appeal #11 by alice@leetkob.local/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: /Appeal #12 by bob@leetkob.local/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText('No matching appeals')).not.toBeInTheDocument();
    expect(router.state.location.search).not.toContain('appealPage=');
    expect(router.state.location.search).toContain('appealStatus=pending');
  });

  it('validates response in Unicode code points and accepts an appeal with the exact contract payload', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };
    const sentBodies: unknown[] = [];

    mockLabWithAppeals(83, appealsRef);
    server.use(
      http.put('*/v1/appeals/11/decision', async ({ request }) => {
        const body = (await request.json()) as {
          status: 'accepted' | 'rejected';
          response: string;
        };
        sentBodies.push(body);
        const updated: TaAppealItem = {
          ...appealsRef.current[0]!,
          status: body.status,
          response: body.response.trim(),
          decidedAt: '2026-12-03T10:00:00.000Z',
          decidedBy: { id: 7, email: 'ta@leetkob.local' },
        };
        appealsRef.current = appealsRef.current.map((a) => (a.id === 11 ? updated : a));
        return HttpResponse.json(updated);
      }),
    );

    renderLab('/ta/labs/83?tab=appeals');

    const aliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    await user.click(within(aliceCard).getByRole('button', { name: 'Review & decide' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Review appeal' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Accept' }));

    const textarea = within(dialog).getByRole('textbox', { name: 'Reason for accepting' });

    await user.type(textarea, '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Accept appeal' }));
    expect(within(dialog).getByText('Enter a reason for your decision.')).toBeInTheDocument();
    expect(sentBodies).toHaveLength(0);

    await user.clear(textarea);
    await user.paste('😀'.repeat(2001));
    expect(within(dialog).getByText('2,001 / 2,000 characters')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Accept appeal' }));
    expect(within(dialog).getByText(/at most 2,000 characters/i)).toBeInTheDocument();
    expect(sentBodies).toHaveLength(0);

    await user.clear(textarea);
    await user.paste('Confirmed: line 12 is commented out 😀');
    expect(within(dialog).getByText('37 / 2,000 characters')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Accept appeal' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sentBodies).toEqual([
      { status: 'accepted', response: 'Confirmed: line 12 is commented out 😀' },
    ]);

    const updatedAliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    expect(within(updatedAliceCard).getByText('Accepted')).toBeInTheDocument();
    expect(
      within(updatedAliceCard).getByText('Confirmed: line 12 is commented out 😀'),
    ).toBeInTheDocument();
    expect(within(updatedAliceCard).getByText(/ta@leetkob.local/)).toBeInTheDocument();

    const appealsTab = screen.getByRole('tab', { name: /Appeals/i });
    expect(within(appealsTab).getByText('1')).toBeInTheDocument();
  });

  it('rejects an appeal with a reason and displays decider and timestamp', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };
    const sentBodies: unknown[] = [];

    mockLabWithAppeals(84, appealsRef);
    server.use(
      http.put('*/v1/appeals/12/decision', async ({ request }) => {
        const body = (await request.json()) as {
          status: 'accepted' | 'rejected';
          response: string;
        };
        sentBodies.push(body);
        const updated: TaAppealItem = {
          ...appealsRef.current[1]!,
          status: body.status,
          response: body.response.trim(),
          decidedAt: '2026-12-03T10:30:00.000Z',
          decidedBy: { id: 9, email: 'lead-ta@leetkob.local' },
        };
        appealsRef.current = appealsRef.current.map((a) => (a.id === 12 ? updated : a));
        return HttpResponse.json(updated);
      }),
    );

    renderLab('/ta/labs/84?tab=appeals');

    const bobCard = await screen.findByRole('article', {
      name: /Appeal #12 by bob@leetkob.local/i,
    });
    await user.click(within(bobCard).getByRole('button', { name: 'Review & decide' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Review appeal' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Reject' }));

    const textarea = within(dialog).getByRole('textbox', { name: 'Reason for rejecting' });
    await user.type(textarea, 'Line 24 is an iterative loop, not a recursive call.');
    await user.click(within(dialog).getByRole('button', { name: 'Reject appeal' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sentBodies).toEqual([
      { status: 'rejected', response: 'Line 24 is an iterative loop, not a recursive call.' },
    ]);

    const updatedBobCard = await screen.findByRole('article', {
      name: /Appeal #12 by bob@leetkob.local/i,
    });
    expect(within(updatedBobCard).getByText('Rejected')).toBeInTheDocument();
    expect(
      within(updatedBobCard).getByText('Line 24 is an iterative loop, not a recursive call.'),
    ).toBeInTheDocument();
    expect(within(updatedBobCard).getByText(/lead-ta@leetkob.local/)).toBeInTheDocument();
  });

  it('handles 409 appeal-decided by showing ProblemAlert and refetching the appeals list', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };
    let fetchCount = 0;

    mockLabWithAppeals(85, appealsRef, {
      onAppealsRequest: () => {
        fetchCount += 1;
      },
    });
    server.use(
      http.put('*/v1/appeals/11/decision', () => {
        appealsRef.current = appealsRef.current.map((a) =>
          a.id === 11
            ? {
                ...a,
                status: 'rejected',
                response: 'Already decided by another TA.',
                decidedAt: '2026-12-03T10:05:00.000Z',
                decidedBy: { id: 8, email: 'other-ta@leetkob.local' },
              }
            : a,
        );
        return HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/appeal-decided',
            title: 'Appeal decided',
            status: 409,
            detail: 'This appeal was already decided with a different outcome.',
          },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        );
      }),
    );

    renderLab('/ta/labs/85?tab=appeals');

    const aliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    const fetchesBefore = fetchCount;

    await user.click(within(aliceCard).getByRole('button', { name: 'Review & decide' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Accept' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Reason for accepting' }),
      'Looks like a comment.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Accept appeal' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Appeal decided')).toBeInTheDocument();
    expect(
      within(alert).getByText('This appeal was already decided with a different outcome.'),
    ).toBeInTheDocument();

    await waitFor(() => expect(fetchCount).toBeGreaterThan(fetchesBefore));
    expect(await screen.findByText('Already decided by another TA.')).toBeInTheDocument();
    expect(screen.getByText(/other-ta@leetkob.local/)).toBeInTheDocument();
  });

  it('handles 400 validation errors from the server inside the dialog', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };

    mockLabWithAppeals(86, appealsRef);
    server.use(
      http.put('*/v1/appeals/11/decision', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/validation',
            title: 'Validation failed',
            status: 400,
            detail: 'One or more fields are invalid.',
            errors: [{ pointer: '/response', detail: 'Response is not allowed.' }],
          },
          { status: 400, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );

    renderLab('/ta/labs/86?tab=appeals');

    const aliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    await user.click(within(aliceCard).getByRole('button', { name: 'Review & decide' }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Reject' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Reason for rejecting' }),
      'Invalid line reference.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Reject appeal' }));

    const alert = await within(dialog).findByRole('alert');
    expect(within(alert).getByText('Validation failed')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Response is not allowed.').length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('shows the original TA judgement on the card and loads full submission code in the decision dialog', async () => {
    const user = userEvent.setup();
    const appealsRef = { current: makeInitialAppeals() };

    mockLabWithAppeals(87, appealsRef);
    server.use(
      http.get('*/v1/labs/87/review-queue', () =>
        HttpResponse.json({
          provisional: false,
          page: 1,
          pageSize: 100,
          total: 1,
          pending: 0,
          items: [
            {
              submissionId: 401,
              student: { id: 1, email: 'alice@leetkob.local' },
              submittedAt: '2026-12-01T10:00:00.000Z',
              constraint: { code: 'C1', text: 'Do not call std::sort.', deduction: 3 },
              verdict: 'unsure',
              evidence: [{ line: 2, text: 'std::sort(a.begin(), a.end());' }],
              source: 'model',
              unsureReason: 'model_unsure',
              decision: {
                verdict: 'violation',
                evidence: [{ line: 2, text: 'std::sort(a.begin(), a.end());' }],
                by: { id: 7, email: 'original-ta@leetkob.local' },
                at: '2026-12-02T09:00:00.000Z',
              },
            },
          ],
        }),
      ),
      http.get('*/v1/submissions/401/review', () =>
        HttpResponse.json({
          submissionId: 401,
          labId: 87,
          student: { id: 1, email: 'alice@leetkob.local' },
          submittedAt: '2026-12-01T10:00:00.000Z',
          status: 'accepted',
          code: '#if 0\nstd::sort(a.begin(), a.end());\n#endif\nint main() { return 0; }\n',
          verdicts: [
            {
              constraint: { code: 'C1', text: 'Do not call std::sort.', deduction: 3 },
              verdict: 'unsure',
              evidence: [{ line: 2, text: 'std::sort(a.begin(), a.end());' }],
              source: 'model',
              unsureReason: 'model_unsure',
              decision: {
                verdict: 'violation',
                evidence: [{ line: 2, text: 'std::sort(a.begin(), a.end());' }],
                by: { id: 7, email: 'original-ta@leetkob.local' },
                at: '2026-12-02T09:00:00.000Z',
              },
            },
          ],
        }),
      ),
    );

    renderLab('/ta/labs/87?tab=appeals');

    const aliceCard = await screen.findByRole('article', {
      name: /Appeal #11 by alice@leetkob.local/i,
    });
    expect(await within(aliceCard).findByText('Original TA judgement')).toBeInTheDocument();
    expect(within(aliceCard).getByText(/original-ta@leetkob.local/)).toBeInTheDocument();
    expect(within(aliceCard).getByText('L2')).toBeInTheDocument();
    expect(within(aliceCard).getByRole('link', { name: /Submission #401/ })).toHaveAttribute(
      'href',
      '/ta/submissions/401?constraint=C1',
    );

    await user.click(within(aliceCard).getByRole('button', { name: 'Review & decide' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Original TA judgement')).toBeInTheDocument();
    expect(await within(dialog).findByText(/int main\(\) \{ return 0; \}/)).toBeInTheDocument();
    expect(within(dialog).getByText('std::sort(a.begin(), a.end());')).toBeInTheDocument();

    // Decision is unselected until chosen after reading the code.
    await user.click(within(dialog).getByRole('button', { name: 'Submit decision' }));
    expect(
      within(dialog).getByText('Choose whether to accept or reject this appeal.'),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('radio', { name: 'Accept' }));
    expect(await within(dialog).findByText('Published mark')).toBeInTheDocument();
    expect(within(dialog).getByText('7')).toBeInTheDocument();
    expect(within(dialog).getByText('10')).toBeInTheDocument();
    expect(within(dialog).getByText('+3')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('radio', { name: 'Reject' }));
    expect(within(dialog).getByText('(unchanged)')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Reject appeal' })).toBeInTheDocument();
  });
});
