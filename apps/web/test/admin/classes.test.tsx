import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  adminHomeMiddleware,
  requireAuthMiddleware,
  requireRole,
  sessionContext,
} from '~/auth/middleware';
import { writeSession, type UserRole } from '~/auth/session';
import AdminClassesPage from '~/routes/admin/classes';
import { server } from '../setup';

interface ClassItem {
  id: number;
  code: string;
  name: string;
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

/** A server that keeps classes, so the page shows a new one only if it asks for the list again. */
function serveClasses(initial: ClassItem[]) {
  const items = [...initial];
  const sent: unknown[] = [];
  server.use(
    http.get('*/v1/classes', () => HttpResponse.json({ items })),
    http.post('*/v1/classes', async ({ request }) => {
      const body = (await request.json()) as { code: string; name: string };
      sent.push(body);
      const created = { id: items.length + 1, ...body };
      items.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
  );
  return { sent };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/', element: <AdminClassesPage /> }]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'New class' }));
  return within(await screen.findByRole('dialog', { name: 'New class' }));
}

describe('AdminClassesPage', () => {
  it('lists the classes, newest first', async () => {
    serveClasses([
      { id: 1, code: 'OLD', name: 'First class' },
      { id: 2, code: 'NEW', name: 'Second class' },
    ]);
    renderPage();
    await screen.findByText('OLD');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(['NEWSecond class', 'OLDFirst class']);
  });

  it('says so when there are no classes', async () => {
    serveClasses([]);
    renderPage();
    expect(await screen.findByText('No classes yet')).toBeInTheDocument();
  });

  it('shows the problem, and not an empty list, when the list cannot be loaded', async () => {
    server.use(http.get('*/v1/classes', () => problem('internal', 500)));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of internal.');
    expect(screen.queryByText('No classes yet')).not.toBeInTheDocument();
  });

  it('creates a class, trims what was typed, closes, and shows the class at the top', async () => {
    const user = userEvent.setup();
    const { sent } = serveClasses([{ id: 1, code: 'OLD', name: 'First class' }]);
    renderPage();
    const dialog = await openDialog(user);
    const submit = dialog.getByRole('button', { name: 'Create class' });
    await user.type(dialog.getByLabelText('Code'), ' CSC1 ');
    expect(submit).toBeDisabled();
    await user.type(dialog.getByLabelText('Name'), ' Web ');
    await user.click(submit);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([{ code: 'CSC1', name: 'Web' }]);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('CSC1Web');
  });

  it('shows a taken code at the field, keeps what was typed, and starts clean next time', async () => {
    const user = userEvent.setup();
    serveClasses([]);
    server.use(http.post('*/v1/classes', () => problem('class-code-taken', 409)));
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Code'), 'CSC1');
    await user.type(dialog.getByLabelText('Name'), 'Web');
    await user.click(dialog.getByRole('button', { name: 'Create class' }));

    expect(await dialog.findByText('Detail of class-code-taken.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Code')).toBeInvalid();
    expect(dialog.getByLabelText('Name')).toHaveValue('Web');

    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    const again = await openDialog(user);
    expect(again.getByLabelText('Code')).toHaveValue('');
    expect(again.queryByText('Detail of class-code-taken.')).not.toBeInTheDocument();
  });

  it('shows the message of the API at the field it is about', async () => {
    const user = userEvent.setup();
    serveClasses([]);
    server.use(
      http.post('*/v1/classes', () =>
        problem('validation', 400, { errors: [{ pointer: '/name', detail: 'is not allowed' }] }),
      ),
    );
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Code'), 'CSC1');
    await user.type(dialog.getByLabelText('Name'), 'Web');
    await user.click(dialog.getByRole('button', { name: 'Create class' }));
    expect(await dialog.findByText('is not allowed')).toBeInTheDocument();
    expect(dialog.getByLabelText('Name')).toBeInvalid();
  });

  it('shows any other failure in the dialog', async () => {
    const user = userEvent.setup();
    serveClasses([]);
    server.use(http.post('*/v1/classes', () => problem('internal', 500)));
    renderPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Code'), 'CSC1');
    await user.type(dialog.getByLabelText('Name'), 'Web');
    await user.click(dialog.getByRole('button', { name: 'Create class' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Detail of internal.');
  });
});

describe('where each role lands', () => {
  function renderApp(role: UserRole, path: string) {
    const user = { id: 1, email: `${role}@example.edu`, role };
    writeSession({
      token: 'token',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      user,
    });
    server.use(http.get('*/v1/me', () => HttpResponse.json(user)));
    const router = createMemoryRouter(
      [
        {
          middleware: [requireAuthMiddleware, adminHomeMiddleware],
          loader: ({ context }) => context.get(sessionContext),
          element: <Outlet />,
          children: [
            { path: '/', element: <div>Shared home</div> },
            {
              middleware: [requireRole(['admin'])],
              loader: () => null,
              element: <Outlet />,
              children: [{ path: '/admin/classes', element: <div>Admin classes</div> }],
            },
          ],
        },
      ],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
  }

  it('an admin who opens / gets the admin class list', async () => {
    renderApp('admin', '/');
    expect(await screen.findByText('Admin classes')).toBeInTheDocument();
  });

  it.each(['ta', 'student'] as const)(
    'a %s stays at /, also when opening an admin page',
    async (role) => {
      renderApp(role, '/admin/classes');
      expect(await screen.findByText('Shared home')).toBeInTheDocument();
    },
  );
});
