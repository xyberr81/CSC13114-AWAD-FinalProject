import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import ChangePasswordPage from '~/routes/app/password';
import { server } from './setup';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter([{ path: '/password', element: <ChangePasswordPage /> }], {
    initialEntries: ['/password'],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('ChangePasswordPage', () => {
  it('changes the password and empties the fields', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.put('*/v1/me/password', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    const current = screen.getByLabelText('Current password');
    const next = screen.getByLabelText('New password');
    const submit = screen.getByRole('button', { name: 'Change password' });
    await user.type(current, 'old-pass');
    await user.type(next, '1234567');
    expect(submit).toBeDisabled();
    await user.type(next, '8');
    await user.click(submit);

    expect(await screen.findByText('Your password is changed.')).toHaveAttribute('role', 'status');
    expect(sent).toEqual([{ currentPassword: 'old-pass', newPassword: '12345678' }]);
    expect(current).toHaveValue('');
    expect(next).toHaveValue('');
  });

  it('shows a wrong current password at its field', async () => {
    const user = userEvent.setup();
    server.use(
      http.put('*/v1/me/password', () =>
        HttpResponse.json(
          {
            type: 'https://leetkob.example/problems/wrong-password',
            title: 'Wrong password',
            status: 422,
            detail: 'The password is not yours.',
          },
          { status: 422, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    renderPage();

    await user.type(screen.getByLabelText('Current password'), 'wrong');
    await user.type(screen.getByLabelText('New password'), '12345678');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('The password is not yours.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInvalid();
    expect(screen.getByLabelText('New password')).toHaveValue('12345678');
    expect(screen.queryByText('Your password is changed.')).not.toBeInTheDocument();
  });
});
