import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import UserAccessPage from './UserAccessPage';

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'admin', name: 'A', permissions: ['access.sessions'] },
    status: 'authenticated',
  });
  get.mockResolvedValue({ data: { data: [] } });
});

describe('UserAccessPage reset password', () => {
  it('shows the temporary password once after confirming', async () => {
    post.mockResolvedValue({
      data: { temporaryPassword: 'Abcd2345wxyz9K', mustChangePassword: true },
    });
    renderScreen(<UserAccessPage />, '/admin/user-access/:userId');
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password' }));
    const buttons = await screen.findAllByRole('button', { name: 'Reset password' });
    await userEvent.click(buttons[buttons.length - 1]!);
    expect(await screen.findByText('Abcd2345wxyz9K')).toBeInTheDocument();
    expect((post.mock.calls[0] as unknown[])[0]).toMatch(/\/reset-password$/);
    await userEvent.click(screen.getByRole('button', { name: 'I have noted it' }));
    await waitFor(() => expect(document.body.textContent).not.toContain('Abcd2345wxyz9K'));
  });
});
