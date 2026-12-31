import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { readSession } from '~/auth/session';
import LoginPage from '~/routes/auth/login';
import { server } from './setup';

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/', element: <div>Dashboard Landing</div> },
    ],
    { initialEntries: ['/login'] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return { router };
}

describe('LoginPage', () => {
  it('signs in, stores the session, and navigates to /', async () => {
    const user = userEvent.setup();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    server.use(
      http.post('*/v1/auth/login', async ({ request }) => {
        const body = (await request.json()) as { email: string; password: string };
        expect(body).toEqual({ email: 'ta@example.edu', password: 'secret' });
        return HttpResponse.json({
          token: 'jwt-token-123',
          expiresAt,
          user: { id: 7, email: 'ta@example.edu', role: 'ta' },
        });
      }),
    );

    renderLogin();

    await user.type(screen.getByLabelText('Email'), 'ta@example.edu');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Landing')).toBeInTheDocument();
    });

    expect(readSession()).toEqual({
      token: 'jwt-token-123',
      expiresAt,
      user: { id: 7, email: 'ta@example.edu', role: 'ta' },
    });
  });

  it('renders RFC 9457 problem+json errors from the API', async () => {
    const user = userEvent.setup();

    server.use(
      http.post('*/v1/auth/login', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/invalid-credentials',
            title: 'Invalid credentials',
            status: 401,
            detail: 'The email or the password is wrong.',
          },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );

    renderLogin();

    await user.type(screen.getByLabelText('Email'), 'ta@example.edu');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid credentials');
    expect(alert).toHaveTextContent('The email or the password is wrong.');
    expect(readSession()).toBeNull();
  });

  it('says the server did not answer when the API is down behind the proxy', async () => {
    const user = userEvent.setup();
    server.use(http.post('*/v1/auth/login', () => new HttpResponse(null, { status: 502 })));

    renderLogin();

    await user.type(screen.getByLabelText('Email'), 'ta@example.edu');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The server did not answer. Try again in a moment.');
    expect(alert).not.toHaveTextContent('token');
    expect(readSession()).toBeNull();
  });

  it('shows the typed password and hides it again', async () => {
    const user = userEvent.setup();
    renderLogin();

    const password = screen.getByLabelText('Password');
    const toggle = screen.getByRole('button', { name: 'Show password' });
    await user.type(password, 'secret');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(toggle);
    expect(password).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(password).toHaveValue('secret');

    await user.click(toggle);
    expect(password).toHaveAttribute('type', 'password');
  });
});
