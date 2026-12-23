import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setTimeout as sleep } from 'node:timers/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import StudentSubmissionPage, { POLL_MS } from '~/routes/student/submission';
import { server } from './setup';
import { HOUR, labBody, past, problem, renderAt, signInStudent } from './student-test-utils';

beforeEach(signInStudent);

describe('student submission page', () => {
  function submissionBody(overrides: Record<string, unknown> = {}) {
    return {
      id: 41,
      labId: 7,
      language: 'cpp',
      status: 'accepted',
      createdAt: past(HOUR),
      tests: [
        { position: 1, status: 'accepted', timeMs: 12, memoryKb: 3500 },
        { position: 2, status: 'accepted', timeMs: 9, memoryKb: null },
      ],
      marks: null,
      ...overrides,
    };
  }

  it('keeps asking while the submission is queued, then shows the tests', async () => {
    let calls = 0;
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.get('*/v1/submissions/:submissionId', () => {
        calls += 1;
        return HttpResponse.json(
          calls === 1 ? submissionBody({ status: 'queued', tests: [] }) : submissionBody(),
        );
      }),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText(/this page updates by itself/)).toBeVisible();
    expect(await screen.findByText('#1', {}, { timeout: 4000 })).toBeVisible();
    expect(screen.getAllByText('AC')).toHaveLength(2);
    expect(screen.getByText('3.4 MB')).toBeVisible();
  });

  it('stops asking once the submission cannot be read', async () => {
    let calls = 0;
    server.use(
      http.get('*/v1/submissions/:submissionId', () => {
        calls += 1;
        return problem(404, 'not-found', 'Not found', 'Submission 41 does not exist.');
      }),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Submission 41 does not exist.');
    await sleep(POLL_MS * 1.5);
    expect(calls).toBe(1);
  });

  it('keeps the page and says to reload when asking again fails', async () => {
    let calls = 0;
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.get('*/v1/submissions/:submissionId', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(submissionBody({ status: 'judging', tests: [] }))
          : problem(503, 'unavailable', 'Service unavailable', 'Try again in a moment.');
      }),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText(/this page updates by itself/)).toBeVisible();
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
      'Try again in a moment.',
    );
    expect(screen.getByText('Judging. Reload the page to ask again.')).toBeVisible();
  });

  it('stops asking once the submission is judged', async () => {
    let calls = 0;
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.get('*/v1/submissions/:submissionId', () => {
        calls += 1;
        return HttpResponse.json(submissionBody());
      }),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText('#1')).toBeVisible();
    await sleep(POLL_MS * 1.5);
    expect(calls).toBe(1);
  });

  it('does not claim marks are unpublished when the lab cannot be read', async () => {
    server.use(
      http.get('*/v1/labs/:labId', async () => {
        await sleep(200);
        return problem(503, 'unavailable', 'Service unavailable', 'Try again in a moment.');
      }),
      http.get('*/v1/submissions/:submissionId', () => HttpResponse.json(submissionBody())),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText('Checking whether marks are published…')).toBeVisible();
    expect(screen.queryByText(/Not published yet/)).toBeNull();
    expect(await screen.findByText(/Could not check whether marks are published/)).toBeVisible();
    expect(screen.queryByText(/Not published yet/)).toBeNull();
  });

  it('says marks are not published yet, and shows no verdict', async () => {
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.get('*/v1/submissions/:submissionId', () => HttpResponse.json(submissionBody())),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText(/Not published yet/)).toBeVisible();
    expect(screen.queryByText(/\b(pass|violation|unsure)\b/i)).toBeNull();
  });

  it('shows the score and every deduction with its evidence after Publish', async () => {
    server.use(
      http.get('*/v1/labs/:labId', () =>
        HttpResponse.json(labBody({ deadline: past(), publishedAt: past(HOUR) })),
      ),
      http.get('*/v1/submissions/:submissionId', () =>
        HttpResponse.json(
          submissionBody({
            marks: {
              score: 7,
              deductions: [
                {
                  constraint: { code: 'C1', text: 'Do not call std::sort.', deduction: 3 },
                  evidence: [{ line: 12, text: 'std::sort(a.begin(), a.end());' }],
                },
              ],
            },
          }),
        ),
      ),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText('7')).toBeVisible();
    expect(screen.getByText('C1')).toBeVisible();
    expect(screen.getByText('−3')).toBeVisible();
    expect(screen.getByText('std::sort(a.begin(), a.end());')).toBeVisible();
    expect(screen.getByText('12')).toBeVisible();
  });

  it('explains that an older submission is not the counted one', async () => {
    server.use(
      http.get('*/v1/labs/:labId', () =>
        HttpResponse.json(labBody({ deadline: past(), publishedAt: past(HOUR) })),
      ),
      http.get('*/v1/submissions/:submissionId', () => HttpResponse.json(submissionBody())),
    );
    renderAt(
      '/student/submissions/41',
      '/student/submissions/:submissionId',
      <StudentSubmissionPage />,
    );

    expect(await screen.findByText(/not your counted submission/)).toBeVisible();
  });
});
