import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setTimeout as sleep } from 'node:timers/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Appeal } from '~/routes/student/_components/appeals';
import StudentSubmissionPage from '~/routes/student/submission';
import { server } from './setup';
import {
  future,
  HOUR,
  labBody,
  past,
  problem,
  renderAt,
  signInStudent,
} from './student-test-utils';

beforeEach(signInStudent);

const SORT = { code: 'NO_STD_SORT', text: 'Do not call `std::sort`.', deduction: 3 };
const GLOBALS = { code: 'NO_GLOBALS', text: 'Do not use global variables.', deduction: 2 };

function appeal(overrides: Partial<Appeal>): Appeal {
  return {
    id: 1,
    submissionId: 41,
    constraint: SORT,
    reason: 'Line 12 sorts a copy that is never printed.',
    status: 'pending',
    createdAt: past(HOUR),
    response: null,
    decidedAt: null,
    ...overrides,
  };
}

function graded({
  appeals = [] as Appeal[],
  appealsUntil = future(6 * 24 * HOUR),
  deductions = [SORT, GLOBALS],
} = {}) {
  return {
    id: 41,
    labId: 7,
    language: 'cpp',
    status: 'accepted',
    createdAt: past(2 * 24 * HOUR),
    tests: [{ position: 1, status: 'accepted', timeMs: 12, memoryKb: null }],
    marks: {
      score: 10 - deductions.reduce((sum, d) => sum + d.deduction, 0),
      appealsUntil,
      deductions: deductions.map((c, i) => ({
        constraint: c,
        evidence: [{ line: 12 + i, text: `line ${12 + i}` }],
      })),
    },
    appeals,
  };
}

function serve(body: () => ReturnType<typeof graded>) {
  server.use(
    http.get('*/v1/labs/:labId', () =>
      HttpResponse.json(labBody({ deadline: past(), publishedAt: past(24 * HOUR) })),
    ),
    http.get('*/v1/submissions/:submissionId', () => HttpResponse.json(body())),
  );
}

function open() {
  return renderAt(
    '/student/submissions/41',
    '/student/submissions/:submissionId',
    <StudentSubmissionPage />,
  );
}

function deduction(code: string) {
  const heading = screen.getByRole('heading', { name: code });
  const section = heading.closest('section');
  if (!section) throw new Error(`no section for ${code}`);
  return within(section);
}

describe('student appeals', () => {
  it('appeals one deduction with a reason, then shows it pending', async () => {
    const user = userEvent.setup();
    let appeals: Appeal[] = [];
    const posted: unknown[] = [];
    serve(() => graded({ appeals }));
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', async ({ request, params }) => {
        expect(params.submissionId).toBe('41');
        const body = (await request.json()) as { constraintCode: string; reason: string };
        posted.push(body);
        appeals = [appeal({ reason: body.reason })];
        return HttpResponse.json(appeals[0], { status: 201 });
      }),
    );
    open();

    expect(await screen.findByText(/You can appeal a deduction until/)).toBeVisible();
    await user.click(deduction('NO_STD_SORT').getByRole('button', { name: /Appeal/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Appeal NO_STD_SORT' });
    await user.type(
      within(dialog).getByLabelText(/Why didn.t your code break/),
      'The call on line 12 sorts a copy that is never printed.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    await waitFor(() => expect(deduction('NO_STD_SORT').getByText('Appeal pending')).toBeVisible());
    expect(posted).toEqual([
      {
        constraintCode: 'NO_STD_SORT',
        reason: 'The call on line 12 sorts a copy that is never printed.',
      },
    ]);
    expect(deduction('NO_STD_SORT').queryByRole('button', { name: /Appeal/ })).toBeNull();
    expect(deduction('NO_GLOBALS').getByRole('button', { name: /Appeal/ })).toBeVisible();
  });

  it('refuses a reason shorter than 10 characters without calling the API', async () => {
    const user = userEvent.setup();
    let posts = 0;
    serve(() => graded());
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', () => {
        posts += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Why didn.t your code break/), 'no');
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    expect(await within(dialog).findByText(/at least 10 characters/)).toBeVisible();
    expect(posts).toBe(0);
  });

  // appeals.md §1: lengths count code points after trimming.
  it.each([
    ['5 emoji, 10 UTF-16 units', '😀'.repeat(5)],
    ['2 characters and 8 spaces', 'ok        '],
    ['2001 characters', 'a'.repeat(2001)],
  ])('refuses %s without calling the API', async (_name, reason) => {
    const user = userEvent.setup();
    let posts = 0;
    serve(() => graded());
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', () => {
        posts += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText(/Why didn.t your code break/));
    await user.paste(reason);
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    expect(await within(dialog).findByText(/at (least 10|most 2,000) characters/)).toBeVisible();
    expect(posts).toBe(0);
  });

  it.each([
    ['10 emoji', '😀'.repeat(10)],
    ['2000 emoji between spaces', `  ${'😀'.repeat(2000)}  `],
  ])('sends %s', async (_name, reason) => {
    const user = userEvent.setup();
    let posts = 0;
    serve(() => graded());
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', () => {
        posts += 1;
        return HttpResponse.json(appeal({ reason: reason.trim() }), { status: 201 });
      }),
    );
    open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText(/Why didn.t your code break/));
    await user.paste(reason);
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    await waitFor(() => expect(posts).toBe(1));
  });

  it('brings the page up to date and says why when the deduction is gone meanwhile', async () => {
    const user = userEvent.setup();
    let deductions = [SORT, GLOBALS];
    serve(() => graded({ deductions }));
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', () => {
        deductions = [GLOBALS];
        return problem(409, 'not-deducted', 'Not deducted', 'NO_STD_SORT is not a deduction.');
      }),
    );
    open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/Why didn.t your code break/),
      'The call on line 12 sorts a copy that is never printed.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    await waitFor(() => expect(screen.queryByRole('heading', { name: 'NO_STD_SORT' })).toBeNull());
    expect(screen.getByRole('alert')).toHaveTextContent('NO_STD_SORT is not a deduction.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the typed reason when reading the submission again fails', async () => {
    const user = userEvent.setup();
    serve(() => graded());
    const { queryClient } = open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    await user.type(await screen.findByLabelText(/Why didn.t your code break/), 'It is dead code.');
    server.use(
      http.get('*/v1/submissions/:submissionId', () =>
        problem(503, 'unavailable', 'Service unavailable', 'Try again in a moment.'),
      ),
    );
    await act(async () => {
      await queryClient.refetchQueries();
      await sleep(50);
    });

    expect(screen.getByLabelText(/Why didn.t your code break/)).toHaveValue('It is dead code.');
    expect(screen.getByText('Try again in a moment.')).toBeInTheDocument();
  });

  it("shows the server's problem when the window has closed meanwhile", async () => {
    const user = userEvent.setup();
    let appealsUntil = future(HOUR);
    serve(() => graded({ appealsUntil }));
    server.use(
      http.post('*/v1/submissions/:submissionId/appeals', () => {
        appealsUntil = past(1000);
        return problem(
          409,
          'appeal-window-closed',
          'Appeal window closed',
          'Appeals for lab 7 closed.',
        );
      }),
    );
    open();

    await user.click(await screen.findByRole('button', { name: /Appeal NO_STD_SORT/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/Why didn.t your code break/),
      'The call on line 12 sorts a copy that is never printed.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Send appeal' }));

    expect(await screen.findByText(/Appeals closed on/)).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('Appeals for lab 7 closed.');
    expect(screen.queryByRole('button', { name: /Appeal/ })).toBeNull();
  });

  it("shows a rejected appeal with the TA's reason, and offers no second appeal", async () => {
    serve(() =>
      graded({
        appeals: [
          appeal({
            status: 'rejected',
            response: 'Line 12 is real code: it sorts the array you print.',
            decidedAt: past(HOUR / 2),
          }),
        ],
      }),
    );
    open();

    await screen.findByRole('heading', { name: 'NO_STD_SORT' });
    const sort = deduction('NO_STD_SORT');
    expect(sort.getByText('Appeal rejected')).toBeVisible();
    expect(sort.getByText('Line 12 is real code: it sorts the array you print.')).toBeVisible();
    expect(sort.queryByRole('button', { name: /Appeal/ })).toBeNull();
  });

  it('lists an accepted appeal under the removed deductions', async () => {
    serve(() =>
      graded({
        deductions: [GLOBALS],
        appeals: [
          appeal({
            status: 'accepted',
            response: 'Agreed, that copy is dead code.',
            decidedAt: past(HOUR / 2),
          }),
        ],
      }),
    );
    open();

    expect(await screen.findByText('8')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Removed after appeal' })).toBeVisible();
    // Not "+3": the score has a floor of 0, so the points given back can be fewer.
    expect(screen.getByText('−3 removed')).toBeVisible();
    expect(screen.getByText('Agreed, that copy is dead code.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'NO_STD_SORT' })).toBeNull();
  });

  it('offers no appeal once the window has closed', async () => {
    serve(() => graded({ appealsUntil: past(HOUR) }));
    open();

    expect(await screen.findByText(/Appeals closed on/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Appeal/ })).toBeNull();
  });
});
