import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import AdminUsersPage from '~/routes/admin/users';
import { server } from '../setup';

interface UserItem {
  id: number;
  email: string;
  role: 'admin' | 'ta' | 'student';
  createdAt: string;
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

/** Keeps accounts newest first and answers `q` and `page` as GET /v1/users does. */
function serveUsers(initial: Omit<UserItem, 'createdAt'>[]) {
  const items: UserItem[] = initial.map((u) => ({ ...u, createdAt: '2026-12-23T00:00:00.000Z' }));
  const sent: unknown[] = [];
  const queries: URLSearchParams[] = [];
  server.use(
    http.get('*/v1/users', ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      const q = params.get('q')?.toLowerCase() ?? '';
      const page = Number(params.get('page') ?? '1');
      const pageSize = Number(params.get('pageSize') ?? '20');
      const matching = [...items]
        .sort((a, b) => b.id - a.id)
        .filter((u) => u.email.toLowerCase().includes(q));
      return HttpResponse.json({
        items: matching.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: matching.length,
      });
    }),
    http.post('*/v1/users', async ({ request }) => {
      const body = (await request.json()) as {
        email: string;
        password: string;
        role: UserItem['role'];
      };
      sent.push(body);
      const created = {
        id: items.length + 1,
        email: body.email,
        role: body.role,
        createdAt: '2026-12-23T01:00:00.000Z',
      };
      items.push(created);
      return HttpResponse.json(
        { id: created.id, email: created.email, role: created.role },
        { status: 201 },
      );
    }),
  );
  return { sent, queries };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/', element: <AdminUsersPage /> }]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'New account' }));
  return within(await screen.findByRole('dialog', { name: 'New account' }));
}

describe('AdminUsersPage', () => {
  it('lists the accounts, newest first, with their role', async () => {
    serveUsers([
      { id: 1, email: 'admin@example.edu', role: 'admin' },
      { id: 2, email: 'ta@example.edu', role: 'ta' },
    ]);
    renderPage();
    await screen.findByText('ta@example.edu');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      'ta@example.eduTASet password',
      'admin@example.eduAdmin',
    ]);
  });

  it('asks the API for the accounts whose email has what was typed', async () => {
    const user = userEvent.setup();
    const { queries } = serveUsers([
      { id: 1, email: 'ann@example.edu', role: 'student' },
      { id: 2, email: 'bob@example.edu', role: 'student' },
    ]);
    renderPage();
    await screen.findByText('bob@example.edu');
    await user.type(screen.getByLabelText('Search by email'), ' ann ');
    await waitFor(() => expect(screen.queryByText('bob@example.edu')).not.toBeInTheDocument());
    expect(screen.getByText('ann@example.edu')).toBeInTheDocument();
    expect(queries.at(-1)?.get('q')).toBe('ann');
  });

  it('sends one search after the typing stops and keeps the table until it is answered', async () => {
    const user = userEvent.setup();
    const { queries } = serveUsers([
      { id: 1, email: 'ann@example.edu', role: 'student' },
      { id: 2, email: 'bob@example.edu', role: 'student' },
    ]);
    renderPage();
    await screen.findByText('bob@example.edu');
    const searches: (string | null)[] = [];
    server.use(
      http.get('*/v1/users', async ({ request }) => {
        searches.push(new URL(request.url).searchParams.get('q'));
        await delay(100);
      }),
    );

    await user.type(screen.getByLabelText('Search by email'), 'ann');
    await waitFor(() => expect(searches).not.toHaveLength(0));
    expect(screen.getByText('bob@example.edu')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading accounts' })).not.toBeInTheDocument();

    await waitFor(() => expect(screen.queryByText('bob@example.edu')).not.toBeInTheDocument());
    expect(screen.getByText('ann@example.edu')).toBeInTheDocument();
    expect(searches).toEqual(['ann']);
    expect(queries.at(-1)?.get('q')).toBe('ann');
  });

  it('pages through more than 20 accounts', async () => {
    const user = userEvent.setup();
    serveUsers(
      Array.from({ length: 21 }, (_, i) => ({
        id: i + 1,
        email: `s${i + 1}@example.edu`,
        role: 'student' as const,
      })),
    );
    renderPage();
    expect(await screen.findByText('Page 1 of 2 (21 total)')).toBeInTheDocument();
    expect(screen.queryByText('s1@example.edu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('s1@example.edu')).toBeInTheDocument();
  });

  it('shows the problem, and not an empty list, when the list cannot be loaded', async () => {
    server.use(http.get('*/v1/users', () => problem('internal', 500)));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of internal.');
    expect(screen.queryByText('No accounts yet')).not.toBeInTheDocument();
  });

  it('creates an account with the chosen role and shows it at the top', async () => {
    const user = userEvent.setup();
    const { sent } = serveUsers([{ id: 1, email: 'admin@example.edu', role: 'admin' }]);
    renderPage();
    const dialog = await openDialog(user);
    const submit = dialog.getByRole('button', { name: 'Create account' });
    await user.type(dialog.getByLabelText('Email'), ' ta@example.edu ');
    await user.type(dialog.getByLabelText('Password'), '1234567');
    expect(submit).toBeDisabled();
    await user.type(dialog.getByLabelText('Password'), '8');
    await user.click(dialog.getByRole('radio', { name: 'TA' }));
    await user.click(submit);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([{ email: 'ta@example.edu', password: '12345678', role: 'ta' }]);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('ta@example.eduTA');
  });

  it('shows the typed password and hides it again', async () => {
    const user = userEvent.setup();
    serveUsers([]);
    renderPage();
    const dialog = await openDialog(user);
    const password = dialog.getByLabelText('Password');
    const toggle = dialog.getByRole('button', { name: 'Show password' });
    await user.type(password, 'secret-12');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(toggle);
    expect(password).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(password).toHaveValue('secret-12');

    await user.click(toggle);
    expect(password).toHaveAttribute('type', 'password');
  });

  it('makes a student account when no role is chosen', async () => {
    const user = userEvent.setup();
    const { sent } = serveUsers([]);
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Email'), 's@example.edu');
    await user.type(dialog.getByLabelText('Password'), '12345678');
    await user.click(dialog.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ role: 'student' });
  });

  it('shows a taken email at the field and starts clean next time', async () => {
    const user = userEvent.setup();
    serveUsers([]);
    server.use(http.post('*/v1/users', () => problem('email-taken', 409)));
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Email'), 's@example.edu');
    await user.type(dialog.getByLabelText('Password'), '12345678');
    await user.click(dialog.getByRole('button', { name: 'Create account' }));

    expect(await dialog.findByText('Detail of email-taken.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Email')).toBeInvalid();

    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    const again = await openDialog(user);
    expect(again.getByLabelText('Email')).toHaveValue('');
    expect(again.getByLabelText('Password')).toHaveValue('');
  });

  it('shows the message of the API at the field it is about', async () => {
    const user = userEvent.setup();
    serveUsers([]);
    server.use(
      http.post('*/v1/users', () =>
        problem('validation', 400, { errors: [{ pointer: '/email', detail: 'is not an email' }] }),
      ),
    );
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Email'), 'nope');
    await user.type(dialog.getByLabelText('Password'), '12345678');
    await user.click(dialog.getByRole('button', { name: 'Create account' }));
    expect(await dialog.findByText('is not an email')).toBeInTheDocument();
    expect(dialog.getByLabelText('Email')).toBeInvalid();
  });

  it('sets a new password for a TA after the admin confirms with their own', async () => {
    const user = userEvent.setup();
    serveUsers([
      { id: 1, email: 'admin@example.edu', role: 'admin' },
      { id: 2, email: 'ta@example.edu', role: 'ta' },
    ]);
    const sent: { userId: string; body: unknown }[] = [];
    server.use(
      http.put('*/v1/users/:userId/password', async ({ params, request }) => {
        sent.push({ userId: String(params.userId), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Set a new password for ta@example.edu' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Set a new password' }));
    const submit = dialog.getByRole('button', { name: 'Set password' });
    await user.type(dialog.getByLabelText('New password'), '1234567');
    await user.type(dialog.getByLabelText('Your password'), 'admin-pass');
    expect(submit).toBeDisabled();
    await user.type(dialog.getByLabelText('New password'), '8');
    await user.click(submit);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([
      { userId: '2', body: { adminPassword: 'admin-pass', newPassword: '12345678' } },
    ]);
    expect(screen.getByText('ta@example.edu has a new password.')).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('offers no new password for an admin account', async () => {
    serveUsers([
      { id: 1, email: 'admin@example.edu', role: 'admin' },
      { id: 2, email: 's@example.edu', role: 'student' },
    ]);
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Set a new password for s@example.edu' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Set a new password for admin@example.edu' }),
    ).not.toBeInTheDocument();
  });

  it('shows a wrong admin password at its field and keeps the dialog open', async () => {
    const user = userEvent.setup();
    serveUsers([{ id: 2, email: 'ta@example.edu', role: 'ta' }]);
    server.use(http.put('*/v1/users/:userId/password', () => problem('wrong-password', 422)));
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Set a new password for ta@example.edu' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Set a new password' }));
    await user.type(dialog.getByLabelText('New password'), '12345678');
    await user.type(dialog.getByLabelText('Your password'), 'wrong');
    await user.click(dialog.getByRole('button', { name: 'Set password' }));

    expect(await dialog.findByText('Detail of wrong-password.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Your password')).toBeInvalid();
    expect(screen.queryByText(/has a new password/)).not.toBeInTheDocument();
  });
});
