import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, type Me } from '@/stores/authStore';

const change = vi.fn();
const signOut = vi.fn();
vi.mock('@/api/auth', () => ({
  changePassword: (...a: unknown[]) => change(...a),
  logout: (...a: unknown[]) => signOut(...a),
  restoreSession: vi.fn(),
}));

import { RequireAuth } from '@/app/guards';

const me = (mustChangePassword: boolean): Me => ({
  id: 'u1',
  name: 'Asha',
  permissions: [],
  mustChangePassword,
});

function setup() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <RequireAuth>
            <div>APP HOME</div>
          </RequireAuth>
        ),
      },
    ],
    { initialEntries: ['/'] },
  );
  render(
    <AntdApp>
      <RouterProvider router={router} />
    </AntdApp>,
  );
}

beforeEach(() => {
  change.mockReset().mockResolvedValue(undefined);
  signOut.mockReset().mockResolvedValue(undefined);
});

describe('forced password change', () => {
  it('replaces the app while the temporary password is in force', async () => {
    useAuthStore.getState().setAuthenticated('t', me(true));
    setup();
    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    expect(screen.queryByText('APP HOME')).not.toBeInTheDocument();
    expect(screen.getByText(/10 or more characters/)).toBeInTheDocument();
  });

  it('shows the app when the flag is not set', async () => {
    useAuthStore.getState().setAuthenticated('t', me(false));
    setup();
    expect(await screen.findByText('APP HOME')).toBeInTheDocument();
  });

  it('validates the policy and the confirmation before calling the API', async () => {
    useAuthStore.getState().setAuthenticated('t', me(true));
    setup();
    await userEvent.type(screen.getByLabelText('Temporary password'), 'Temp-Pass-1234');
    await userEvent.type(screen.getByLabelText('New password'), 'short');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'other');
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText(/Use 10 or more characters/)).toBeInTheDocument();
    expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });

  it('sends current and new password, and offers sign out', async () => {
    useAuthStore.getState().setAuthenticated('t', me(true));
    setup();
    await userEvent.type(screen.getByLabelText('Temporary password'), 'Temp-Pass-1234');
    await userEvent.type(screen.getByLabelText('New password'), 'Brand-New-Pass-77');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'Brand-New-Pass-77');
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() =>
      expect(change).toHaveBeenCalledWith({
        currentPassword: 'Temp-Pass-1234',
        newPassword: 'Brand-New-Pass-77',
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: /Sign out/ }));
    expect(signOut).toHaveBeenCalled();
  });
});
