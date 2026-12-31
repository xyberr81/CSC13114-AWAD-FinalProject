import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import AdminClassPage from '~/routes/admin/class';
import { server } from '../setup';

interface Member {
  id: number;
  email: string;
  role: 'ta' | 'student';
}

function problem(slug: string, status: number, extra: object = {}) {
  return HttpResponse.json(
    {
      type: `https://leetkob.example/problems/${slug}`,
      title: slug,
      status,
      detail: `Detail of ${slug}.`,
      ...extra,
    },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

/** Class 7 with its members; a TA added by POST shows only if the page reads the members again. */
function serveClass(initial: Member[]) {
  const members = [...initial];
  const sent: unknown[] = [];
  const removed: number[] = [];
  const renamed: unknown[] = [];
  const cls = { id: 7, code: 'CSC1', name: 'Web' };
  server.use(
    http.get('*/v1/classes', () => HttpResponse.json({ items: [{ ...cls }] })),
    http.patch('*/v1/classes/7', async ({ request }) => {
      const body = (await request.json()) as { name: string };
      renamed.push(body);
      cls.name = body.name;
      return HttpResponse.json({ ...cls });
    }),
    http.get('*/v1/classes/7/members', () => HttpResponse.json({ items: members })),
    http.post('*/v1/classes/7/members', async ({ request }) => {
      const body = (await request.json()) as { email: string; role: 'ta' };
      sent.push(body);
      const user = { id: 100 + members.length, email: body.email, role: body.role };
      members.unshift(user);
      return HttpResponse.json({ classId: 7, user });
    }),
    http.delete('*/v1/classes/7/members/:userId', ({ params }) => {
      const at = members.findIndex((m) => String(m.id) === params.userId);
      if (at < 0) return problem('not-found', 404);
      removed.push(Number(params.userId));
      members.splice(at, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { sent, removed, renamed };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/admin/classes/:classId', element: <AdminClassPage /> },
      { path: '/admin/classes', element: <div>Class list</div> },
    ],
    { initialEntries: ['/admin/classes/7'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('AdminClassPage', () => {
  it('names the class and lists its members with their role', async () => {
    serveClass([
      { id: 3, email: 'ta@example.edu', role: 'ta' },
      { id: 12, email: 'student@example.edu', role: 'student' },
    ]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'CSC1: Web' })).toBeInTheDocument();
    await screen.findByText('ta@example.edu');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      'ta@example.eduTARemove',
      'student@example.eduStudent',
    ]);
  });

  it('says so when the class has no members', async () => {
    serveClass([]);
    renderPage();
    expect(await screen.findByText('No members yet')).toBeInTheDocument();
  });

  it('adds a TA by email, trims it, and shows them in the list', async () => {
    const user = userEvent.setup();
    const { sent } = serveClass([]);
    renderPage();
    const submit = await screen.findByRole('button', { name: 'Add TA' });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('TA email'), ' ta@example.edu ');
    await user.click(submit);

    expect(await screen.findByRole('status')).toHaveTextContent('ta@example.edu is a TA');
    expect(sent).toEqual([{ email: 'ta@example.edu', role: 'ta' }]);
    await waitFor(() =>
      expect(screen.getAllByRole('row')[1]).toHaveTextContent('ta@example.eduTARemove'),
    );
    expect(screen.getByLabelText('TA email')).toHaveValue('');
  });

  it('shows an account that cannot be a TA at the field', async () => {
    const user = userEvent.setup();
    serveClass([]);
    server.use(http.post('*/v1/classes/7/members', () => problem('user-not-eligible', 422)));
    renderPage();
    await user.type(await screen.findByLabelText('TA email'), 'student@example.edu');
    await user.click(screen.getByRole('button', { name: 'Add TA' }));
    expect(await screen.findByText('Detail of user-not-eligible.')).toBeInTheDocument();
    expect(screen.getByLabelText('TA email')).toBeInvalid();
    expect(screen.getByLabelText('TA email')).toHaveValue('student@example.edu');
  });

  it('shows the problem, and no form, when the class cannot be read', async () => {
    serveClass([]);
    server.use(http.get('*/v1/classes/7/members', () => problem('not-found', 404)));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of not-found.');
    expect(screen.queryByLabelText('TA email')).not.toBeInTheDocument();
  });

  it('removes a TA after a confirmation, and offers no removal for a student', async () => {
    const user = userEvent.setup();
    const { removed } = serveClass([
      { id: 3, email: 'ta@example.edu', role: 'ta' },
      { id: 12, email: 'student@example.edu', role: 'student' },
    ]);
    renderPage();
    await screen.findByText('ta@example.edu');
    expect(
      screen.queryByRole('button', { name: 'Remove student@example.edu from the class' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove ta@example.edu from the class' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this TA?' }));
    expect(removed).toEqual([]);
    await user.click(dialog.getByRole('button', { name: 'Remove TA' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(removed).toEqual([3]);
    await waitFor(() => expect(screen.queryByText('ta@example.edu')).not.toBeInTheDocument());
  });

  it('closes without an error when the TA was already removed', async () => {
    const user = userEvent.setup();
    serveClass([{ id: 3, email: 'ta@example.edu', role: 'ta' }]);
    server.use(http.delete('*/v1/classes/7/members/3', () => problem('not-found', 404)));
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Remove ta@example.edu from the class' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this TA?' }));
    await user.click(dialog.getByRole('button', { name: 'Remove TA' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open and shows any other failure', async () => {
    const user = userEvent.setup();
    serveClass([{ id: 3, email: 'ta@example.edu', role: 'ta' }]);
    server.use(http.delete('*/v1/classes/7/members/3', () => problem('internal', 500)));
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Remove ta@example.edu from the class' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this TA?' }));
    await user.click(dialog.getByRole('button', { name: 'Remove TA' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Detail of internal.');
  });

  it('renames the class, trims the name, and keeps the code', async () => {
    const user = userEvent.setup();
    const { renamed } = serveClass([]);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Rename class' }));
    const name = dialog.getByLabelText('Name');
    const save = dialog.getByRole('button', { name: 'Save name' });
    expect(name).toHaveValue('Web');
    expect(save).toBeDisabled();

    await user.clear(name);
    expect(save).toBeDisabled();
    await user.type(name, '  Advanced Web  ');
    await user.click(save);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(renamed).toEqual([{ name: 'Advanced Web' }]);
    expect(await screen.findByRole('heading', { name: 'CSC1: Advanced Web' })).toBeInTheDocument();
  });

  it('keeps the rename dialog open and shows the message at the field', async () => {
    const user = userEvent.setup();
    serveClass([]);
    server.use(
      http.patch('*/v1/classes/7', () =>
        problem('validation', 400, { errors: [{ pointer: '/name', detail: 'is too long' }] }),
      ),
    );
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Rename class' }));
    await user.type(dialog.getByLabelText('Name'), ' 2');
    await user.click(dialog.getByRole('button', { name: 'Save name' }));

    expect(await dialog.findByText('is too long')).toBeInTheDocument();
    expect(dialog.getByLabelText('Name')).toBeInvalid();
    expect(screen.getByRole('dialog', { name: 'Rename class' })).toBeInTheDocument();
  });
});
