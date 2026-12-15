import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { readRecentSubmissions } from '~/routes/student/_components/recent-submissions';
import StudentLabPage from '~/routes/student/lab';
import { server } from './setup';
import {
  future,
  labBody,
  past,
  problem,
  renderAt,
  signInStudent,
  STUDENT_ID,
} from './student-test-utils';

beforeEach(signInStudent);

describe('student lab page', () => {
  it('shows the statement, constraints and review notice', async () => {
    server.use(http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())));
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    expect(await screen.findByRole('heading', { name: 'Sorting with merge sort' })).toBeVisible();
    expect(screen.getByText(/Read n integers/)).toBeVisible();
    expect(screen.getByText('Do not call std::sort.')).toBeVisible();
    expect(screen.getByText(/reviewed by hard rules and by a model/)).toBeVisible();
  });

  it('submits with an Idempotency-Key, remembers the submission and opens its result', async () => {
    const user = userEvent.setup();
    const seen: { key: string | null; body: unknown }[] = [];
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.post('*/v1/labs/:labId/submissions', async ({ request }) => {
        seen.push({ key: request.headers.get('idempotency-key'), body: await request.json() });
        return HttpResponse.json(
          { id: 41, labId: 7, status: 'queued', language: 'cpp', createdAt: future(0) },
          { status: 201 },
        );
      }),
    );
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    await user.type(await screen.findByLabelText('Your C++ code'), 'int main() {{}');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Submission page 41')).toBeInTheDocument();
    expect(seen).toEqual([
      {
        key: expect.stringMatching(/^[0-9a-f-]{32,36}$/) as string,
        body: { language: 'cpp', code: 'int main() {}' },
      },
    ]);
    expect(readRecentSubmissions(STUDENT_ID, 7).map((s) => s.id)).toEqual([41]);
  });

  it('retries a failed submit with the same key, and uses a new key once the code changes', async () => {
    const user = userEvent.setup();
    const keys: (string | null)[] = [];
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.post('*/v1/labs/:labId/submissions', ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        return problem(503, 'unavailable', 'Service unavailable', 'Try again in a moment.');
      }),
    );
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    const editor = await screen.findByLabelText('Your C++ code');
    await user.type(editor, 'int main() {{}');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in a moment.');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).toBe(keys[0]);

    await user.type(editor, ' ');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(keys).toHaveLength(3));
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('refuses empty code without calling the API', async () => {
    const user = userEvent.setup();
    let posts = 0;
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.post('*/v1/labs/:labId/submissions', () => {
        posts += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    await user.type(await screen.findByLabelText('Your C++ code'), '   ');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Paste or load your C++ code first.')).toBeVisible();
    expect(posts).toBe(0);
  });

  it('offers no form once the deadline has passed', async () => {
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody({ deadline: past() }))),
    );
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    expect(await screen.findByText(/This lab is closed/)).toBeVisible();
    expect(screen.queryByLabelText('Your C++ code')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
  });

  it('closes the form when the server answers lab-closed', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/labs/:labId', () => HttpResponse.json(labBody())),
      http.post('*/v1/labs/:labId/submissions', () =>
        problem(409, 'lab-closed', 'Lab closed', 'The deadline of lab 7 has passed.'),
      ),
    );
    renderAt('/student/labs/7', '/student/labs/:labId', <StudentLabPage />);

    await user.type(await screen.findByLabelText('Your C++ code'), 'int main() {{}');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The deadline of lab 7 has passed.');
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
  });
});
