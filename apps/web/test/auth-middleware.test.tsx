import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { requireAuthMiddleware, sessionContext } from '~/auth/middleware';
import { readSession, writeSession } from '~/auth/session';
import { server } from './setup';

function renderProtected() {
  const router = createMemoryRouter([
    {
      path: '/',
      middleware: [requireAuthMiddleware],
      loader: ({ context }) => context.get(sessionContext),
      HydrateFallback: () => null,
      Component: () => <p>Protected page</p>,
    },
    { path: '/login', element: <p>Sign-in page</p> },
  ]);
  render(<RouterProvider router={router} />);
  return router;
}

describe('requireAuthMiddleware', () => {
  beforeEach(() => {
    writeSession({
      token: 'token-1',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: { id: 7, email: 'ta@example.edu', role: 'ta' },
    });
  });

  it('keeps the user signed in when the server fails', async () => {
    server.use(http.get('*/v1/me', () => new HttpResponse(null, { status: 502 })));
    const router = renderProtected();
    expect(await screen.findByText('Protected page')).toBeInTheDocument();
    expect(Object.values(router.state.loaderData)).toEqual([
      { id: 7, email: 'ta@example.edu', role: 'ta' },
    ]);
    expect(readSession()?.token).toBe('token-1');
  });

  it('signs the user out when the token is refused', async () => {
    server.use(http.get('*/v1/me', () => HttpResponse.json({ status: 401 }, { status: 401 })));
    renderProtected();
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(readSession()).toBeNull();
  });

  it('takes the role the server gives over the stored one', async () => {
    server.use(
      http.get('*/v1/me', () =>
        HttpResponse.json({ id: 7, email: 'ta@example.edu', role: 'student' }),
      ),
    );
    renderProtected();
    expect(await screen.findByText('Protected page')).toBeInTheDocument();
    expect(readSession()?.user.role).toBe('student');
  });
});
