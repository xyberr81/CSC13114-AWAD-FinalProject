import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TaSubmissionReviewPage from '~/routes/ta/submission-review';
import { server } from '../setup';

const CODE = [
  '#include <algorithm>',
  '#include <vector>',
  'int main() {',
  '  std::vector<int> a = {3, 1, 2};',
  '  std::sort(a.begin(), a.end());',
  '  return 0;',
  '}',
].join('\n');

interface VerdictFixture {
  code: string;
  verdict: string;
  lines?: number[];
  deduction?: number;
  decision?: { verdict: string; lines?: number[] } | null;
}

function reviewBody(submissionId: number, verdicts: VerdictFixture[], code = CODE) {
  return {
    submissionId,
    labId: 70,
    student: { id: 1, email: `s${submissionId}@leetkob.local` },
    submittedAt: '2026-12-15T10:00:00Z',
    status: 'accepted',
    code,
    verdicts: verdicts.map((v) => ({
      constraint: { code: v.code, text: `${v.code} rule`, deduction: v.deduction ?? 2 },
      verdict: v.verdict,
      evidence: (v.lines ?? []).map((line) => ({ line, text: `evidence ${v.code} L${line}` })),
      source: 'model',
      unsureReason: null,
      decision: v.decision
        ? {
            verdict: v.decision.verdict,
            evidence: (v.decision.lines ?? []).map((line) => ({ line, text: 'ta' })),
            by: { id: 7, email: 'ta@leetkob.local' },
            at: '2026-12-15T11:00:00Z',
          }
        : null,
    })),
  };
}

interface QueueFixture {
  submissionId: number;
  code: string;
  decided?: boolean;
}

function mockLab(
  queue: QueueFixture[],
  opts: { publishedAt?: string | null; requests?: string[] } = {},
) {
  server.use(
    http.get('*/v1/labs/70', () =>
      HttpResponse.json({
        id: 70,
        classId: 10,
        title: 'Lab 07',
        deadline: '2020-01-01T00:00:00Z',
        publishedAt: opts.publishedAt ?? null,
      }),
    ),
    http.get('*/v1/labs/70/review-queue', ({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      opts.requests?.push(`page=${page}&pageSize=${pageSize}`);
      const slice = queue.slice((page - 1) * pageSize, page * pageSize);
      return HttpResponse.json({
        provisional: false,
        page,
        pageSize,
        total: queue.length,
        pending: queue.filter((q) => !q.decided).length,
        items: slice.map((q) => ({
          submissionId: q.submissionId,
          constraint: { code: q.code },
          verdict: 'unsure',
          decision: q.decided ? { verdict: 'pass' } : null,
        })),
      });
    }),
  );
}

function renderReview(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [{ path: '/ta/submissions/:submissionId', element: <TaSubmissionReviewPage /> }],
    { initialEntries: [initialEntry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router };
}

function verdictHeader(code: string) {
  const rail = screen.getByRole('complementary', { name: 'Verdicts' });
  return within(rail).getByRole('button', { name: new RegExp(`^${code}`) });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TaSubmissionReviewPage enhancements', () => {
  it('loads every page of the review queue for prev/next navigation', async () => {
    const requests: string[] = [];
    const queue = Array.from({ length: 150 }, (_, i) => ({
      submissionId: 2000 + i,
      code: 'RULE_A',
    }));
    mockLab(queue, { requests });
    server.use(
      http.get('*/v1/submissions/2120/review', () =>
        HttpResponse.json(reviewBody(2120, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
    );

    renderReview('/ta/submissions/2120');

    expect(await screen.findByText('121 / 150 in queue')).toBeInTheDocument();
    expect(requests).toEqual(['page=1&pageSize=100', 'page=2&pageSize=100']);
  });

  it('shows decision progress, marks queued verdicts and jumps to the next undecided submission', async () => {
    const user = userEvent.setup();
    mockLab([
      { submissionId: 42, code: 'RULE_A' },
      { submissionId: 42, code: 'RULE_B', decided: true },
      { submissionId: 43, code: 'RULE_A', decided: true },
      { submissionId: 44, code: 'RULE_A' },
    ]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'unsure', lines: [3] },
            {
              code: 'RULE_B',
              verdict: 'unsure',
              lines: [5],
              deduction: 3,
              decision: { verdict: 'violation', lines: [5] },
            },
            { code: 'RULE_C', verdict: 'pass' },
          ]),
        ),
      ),
      http.get('*/v1/submissions/44/review', () =>
        HttpResponse.json(reviewBody(44, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
    );

    const { router } = renderReview('/ta/submissions/42');

    expect(await screen.findByText('1 of 2 decided')).toBeInTheDocument();
    expect(screen.getAllByText('In queue')).toHaveLength(1);
    expect(within(verdictHeader('RULE_A')).getByText('In queue')).toBeInTheDocument();
    expect(screen.getByText('Checker: Unsure → TA: Violation (−3)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next undecided' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ta/submissions/44'));
    expect(await screen.findByText('#44')).toBeInTheDocument();
  });

  it('drives selection, pass and violation from the keyboard and advances to the next undecided verdict', async () => {
    const user = userEvent.setup();
    const decisions: { code: string; body: unknown }[] = [];
    mockLab([
      { submissionId: 42, code: 'RULE_A' },
      { submissionId: 42, code: 'RULE_B' },
      { submissionId: 42, code: 'RULE_C' },
    ]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'unsure', lines: [3] },
            { code: 'RULE_B', verdict: 'violation', lines: [5] },
            { code: 'RULE_C', verdict: 'unsure', lines: [4] },
          ]),
        ),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', async ({ params, request }) => {
        const body = await request.json();
        decisions.push({ code: String(params.code), body });
        return HttpResponse.json({ constraint: { code: String(params.code) }, decision: body });
      }),
    );

    renderReview('/ta/submissions/42');
    expect(await screen.findByRole('complementary', { name: 'Verdicts' })).toBeInTheDocument();
    expect(verdictHeader('RULE_A')).toHaveAttribute('aria-current', 'true');

    await user.keyboard('j');
    expect(verdictHeader('RULE_B')).toHaveAttribute('aria-current', 'true');
    await user.keyboard('k');
    expect(verdictHeader('RULE_A')).toHaveAttribute('aria-current', 'true');

    await user.keyboard('p');
    await waitFor(() =>
      expect(decisions).toContainEqual({ code: 'RULE_A', body: { verdict: 'pass' } }),
    );
    await waitFor(() => expect(verdictHeader('RULE_B')).toHaveAttribute('aria-current', 'true'));

    const code = screen.getByRole('region', { name: 'Source code' });
    await user.click(within(code).getByRole('button', { name: 'Toggle line 3' }));
    await user.keyboard('{Shift>}');
    await user.click(within(code).getByRole('button', { name: 'Toggle line 5' }));
    await user.keyboard('{/Shift}');
    expect(within(code).getByText('Lines 3–5')).toBeInTheDocument();

    await user.keyboard('v');
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Evidence line numbers');
    expect(input).toHaveValue('3, 4, 5');
    expect(within(dialog).getByText(/Lines 3–5/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save violation' }));

    await waitFor(() =>
      expect(decisions).toContainEqual({
        code: 'RULE_B',
        body: { verdict: 'violation', lines: [3, 4, 5] },
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(verdictHeader('RULE_C')).toHaveAttribute('aria-current', 'true');
  });

  it('clears the line selection on Escape and toggles the shortcuts dialog with ?', async () => {
    const user = userEvent.setup();
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(reviewBody(42, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
    );

    renderReview('/ta/submissions/42');
    const code = await screen.findByRole('region', { name: 'Source code' });

    await user.click(within(code).getByRole('button', { name: 'Toggle line 2' }));
    expect(within(code).getByText('Lines 2')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(within(code).queryByText('Lines 2')).not.toBeInTheDocument();

    await user.keyboard('?');
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getByText('Next undecided submission')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  it('ignores mutation shortcuts once marks are published', async () => {
    const user = userEvent.setup();
    const decisions: string[] = [];
    mockLab([], { publishedAt: '2026-12-15T12:00:00Z' });
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(reviewBody(42, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', ({ params }) => {
        decisions.push(String(params.code));
        return HttpResponse.json({});
      }),
    );

    renderReview('/ta/submissions/42');
    expect(await screen.findByText('Marks published — decisions are locked.')).toBeInTheDocument();

    await user.keyboard('p');
    await user.keyboard('v');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(decisions).toEqual([]);
    const code = screen.getByRole('region', { name: 'Source code' });
    expect(within(code).queryByRole('button', { name: /Toggle line/ })).not.toBeInTheDocument();
  });

  it('scrolls to evidence, selects a verdict from its gutter tick and shows an inline callout', async () => {
    const user = userEvent.setup();
    const scrolled: (string | null)[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this.getAttribute('data-line'));
    });
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'unsure', lines: [3] },
            { code: 'RULE_B', verdict: 'violation', lines: [5, 6] },
          ]),
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    const code = await screen.findByRole('region', { name: 'Source code' });

    await waitFor(() => expect(scrolled).toContain('3'));
    expect(within(code).getByText('evidence RULE_A L3')).toBeInTheDocument();

    await user.click(within(code).getByRole('button', { name: 'Show RULE_B (line 5)' }));
    expect(verdictHeader('RULE_B')).toHaveAttribute('aria-current', 'true');
    expect(within(code).getByText('evidence RULE_B L5')).toBeInTheDocument();
    expect(within(code).queryByText('evidence RULE_A L3')).not.toBeInTheDocument();

    scrolled.length = 0;
    await user.click(screen.getByRole('button', { name: 'Show line 6' }));
    await waitFor(() => expect(scrolled).toContain('6'));
  });

  it('hides decision buttons on decided cards behind Change decision', async () => {
    const user = userEvent.setup();
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            {
              code: 'RULE_A',
              verdict: 'violation',
              lines: [5],
              decision: { verdict: 'violation', lines: [5] },
            },
            { code: 'RULE_B', verdict: 'pass', lines: [6], decision: { verdict: 'pass' } },
          ]),
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    const changeButtons = await screen.findAllByRole('button', { name: 'Change decision' });
    expect(changeButtons).toHaveLength(2);

    expect(screen.queryByRole('button', { name: 'Confirm violation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm pass' })).not.toBeInTheDocument();

    await user.click(changeButtons[0]!);
    expect(screen.getByRole('button', { name: 'Change to pass' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit lines' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Change to pass' })).not.toBeInTheDocument();
  });
  it('counts lines like the API: CRLF and a final newline add no line', async () => {
    const user = userEvent.setup();
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(
            42,
            [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }],
            CODE.replaceAll('\n', '\r\n') + '\r\n',
          ),
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    const code = await screen.findByRole('region', { name: 'Source code' });
    expect(screen.getByText(/· 7 lines ·/)).toBeInTheDocument();
    expect(within(code).getAllByRole('button', { name: /^Toggle line/ })).toHaveLength(7);
    expect(code.textContent).not.toContain('\r');

    await user.keyboard('v');
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Evidence line numbers');
    await user.clear(input);
    await user.type(input, '8');
    await user.click(within(dialog).getByRole('button', { name: 'Save violation' }));
    expect(within(dialog).getByText('Line 8 is out of range (1–7).')).toBeInTheDocument();
  });

  it('shows a server problem about one evidence line on the lines field', async () => {
    const user = userEvent.setup();
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(reviewBody(42, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/validation-error',
            title: 'Validation failed',
            status: 400,
            detail: 'One or more fields are invalid.',
            errors: [{ pointer: '/lines/0', detail: 'line 3 is blank' }],
          },
          { status: 400, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    await screen.findByRole('region', { name: 'Source code' });
    await user.keyboard('v');
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Evidence line numbers');
    await user.clear(input);
    await user.type(input, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Save violation' }));

    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(input).toHaveAccessibleDescription(/line 3 is blank/);
  });
  it('does not overwrite a decided verdict from the keyboard or the mobile bar', async () => {
    const user = userEvent.setup();
    const decisions: { code: string; body: unknown }[] = [];
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            {
              code: 'RULE_A',
              verdict: 'violation',
              lines: [5],
              decision: { verdict: 'violation', lines: [5] },
            },
          ]),
        ),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', async ({ params, request }) => {
        const body = await request.json();
        decisions.push({ code: String(params.code), body });
        return HttpResponse.json({ constraint: { code: String(params.code) }, decision: body });
      }),
    );

    renderReview('/ta/submissions/42');
    const bar = await screen.findByRole('region', { name: 'Decision for selected verdict' });
    expect(verdictHeader('RULE_A')).toHaveAttribute('aria-current', 'true');

    await user.keyboard('p');
    await user.keyboard('v');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: 'Quick pass RULE_A' })).toBeNull();
    expect(within(bar).queryByRole('button', { name: 'Quick violation RULE_A' })).toBeNull();
    expect(decisions).toEqual([]);

    await user.click(within(bar).getByRole('button', { name: 'Change decision for RULE_A' }));
    await user.click(within(bar).getByRole('button', { name: 'Quick pass RULE_A' }));
    await waitFor(() => expect(decisions).toEqual([{ code: 'RULE_A', body: { verdict: 'pass' } }]));
  });
  it('gates only queued verdicts: a submission outside the queue has nothing to decide', async () => {
    mockLab([{ submissionId: 43, code: 'RULE_A', decided: true }]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'pass' },
            { code: 'RULE_B', verdict: 'pass' },
          ]),
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    const next = await screen.findByRole('button', { name: 'Next undecided' });
    expect(next).toBeDisabled();
    expect(screen.queryByText(/of \d+ decided/)).not.toBeInTheDocument();
  });

  it('claims no decision progress while the queue is still loading', async () => {
    mockLab([{ submissionId: 42, code: 'RULE_A' }]);
    server.use(
      http.get('*/v1/labs/70/review-queue', async () => {
        await delay('infinite');
        return HttpResponse.json({});
      }),
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'unsure', lines: [3] },
            { code: 'RULE_B', verdict: 'pass' },
          ]),
        ),
      ),
    );

    renderReview('/ta/submissions/42');
    expect(await screen.findByRole('complementary', { name: 'Verdicts' })).toBeInTheDocument();
    expect(screen.queryByText(/of \d+ decided/)).not.toBeInTheDocument();
  });
  it('warns when the queue is longer than the client loads', async () => {
    mockLab(Array.from({ length: 5_001 }, (_, i) => ({ submissionId: 3000 + i, code: 'RULE_A' })));
    server.use(
      http.get('*/v1/submissions/3000/review', () =>
        HttpResponse.json(reviewBody(3000, [{ code: 'RULE_A', verdict: 'unsure', lines: [3] }])),
      ),
    );

    renderReview('/ta/submissions/3000');
    expect(
      await screen.findByText(/Only the first 5,000 of 5,001 queue items are loaded/),
    ).toBeInTheDocument();
  });

  it('selects the first undecided queued verdict on load so pressing p decides the right constraint', async () => {
    const user = userEvent.setup();
    const decidedCodes: string[] = [];
    mockLab([
      { submissionId: 42, code: 'RULE_A', decided: true },
      { submissionId: 42, code: 'RULE_B', decided: false },
    ]);
    server.use(
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'pass', decision: { verdict: 'pass' } },
            { code: 'RULE_B', verdict: 'unsure', lines: [5] },
          ]),
        ),
      ),
      http.put('*/v1/submissions/42/verdicts/:code/decision', ({ params }) => {
        decidedCodes.push(String(params.code));
        return HttpResponse.json({
          submissionId: 42,
          constraintCode: String(params.code),
          verdict: 'pass',
          evidence: [],
          decidedBy: { id: 7, email: 'ta@leetkob.local' },
          decidedAt: '2020-01-02T00:00:00Z',
        });
      }),
    );

    renderReview('/ta/submissions/42');
    await screen.findByRole('region', { name: 'Source code' });
    await waitFor(() => expect(verdictHeader('RULE_B')).toHaveAttribute('aria-current', 'true'));

    await user.keyboard('p');
    await waitFor(() => expect(decidedCodes).toEqual(['RULE_B']));
  });
  it('n opens the next undecided submission with its undecided verdict selected, so p decides that one', async () => {
    const user = userEvent.setup();
    const decided: string[] = [];
    mockLab([
      { submissionId: 41, code: 'RULE_A', decided: false },
      { submissionId: 42, code: 'RULE_A', decided: true },
      { submissionId: 42, code: 'RULE_B', decided: false },
    ]);
    server.use(
      http.get('*/v1/submissions/41/review', () =>
        HttpResponse.json(reviewBody(41, [{ code: 'RULE_A', verdict: 'unsure' }])),
      ),
      http.get('*/v1/submissions/42/review', () =>
        HttpResponse.json(
          reviewBody(42, [
            { code: 'RULE_A', verdict: 'violation', lines: [5], decision: { verdict: 'pass' } },
            { code: 'RULE_B', verdict: 'unsure' },
          ]),
        ),
      ),
      http.put('*/v1/submissions/:id/verdicts/:code/decision', ({ params }) => {
        decided.push(`${String(params.id)}/${String(params.code)}`);
        return HttpResponse.json({
          submissionId: Number(params.id),
          constraintCode: String(params.code),
          verdict: 'pass',
          evidence: [],
          decidedBy: { id: 7, email: 'ta@leetkob.local' },
          decidedAt: '2020-01-02T00:00:00Z',
        });
      }),
    );

    const { router } = renderReview('/ta/submissions/41');
    await screen.findByRole('region', { name: 'Source code' });
    await waitFor(() => expect(verdictHeader('RULE_A')).toHaveAttribute('aria-current', 'true'));

    await user.keyboard('n');
    await waitFor(() => expect(router.state.location.pathname).toBe('/ta/submissions/42'));
    await waitFor(() => expect(verdictHeader('RULE_B')).toHaveAttribute('aria-current', 'true'));

    await user.keyboard('p');
    await waitFor(() => expect(decided).toEqual(['42/RULE_B']));
  });
});
