import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import UserAccessPage from './UserAccessPage';

const as = (changeApproval: string[] | undefined) =>
  useAuthStore.setState({
    me: {
      id: 'admin',
      name: 'Admin',
      permissions: ['access.roles', 'access.sessions'],
      roles: [{ code: 'ADMIN', name: 'Administrator', dataScope: 'COMPANY' }],
      ...(changeApproval ? { changeApproval } : {}),
    },
    status: 'authenticated',
  });

beforeEach(() => {
  vi.clearAllMocks();
  get.mockResolvedValue({
    data: { data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } },
  });
  post.mockResolvedValue({ data: {} });
  put.mockResolvedValue({ data: { sessionsRevoked: false } });
});

describe('assigning roles to a user through a change request (D-97)', () => {
  it('the administrator sends the roles for approval when the server says so', async () => {
    as(['access.roles', 'access.field_groups']);
    renderScreen(<UserAccessPage />, '/admin/user-access/:userId');
    expect(await screen.findByTestId('change-notice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Send for approval' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(dialog.querySelector('textarea')!, 'Moves to the new desk');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for approval' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/change-requests');
    expect(body).toMatchObject({
      kind: 'ROLE_ADMIN',
      payload: { op: 'USER_ROLES', id: ':userId', body: { roles: [] } },
      reason: 'Moves to the new desk',
    });
    expect(put).not.toHaveBeenCalled();
  });

  it('without an MD or Director (the server sends no codes) the administrator saves directly', async () => {
    as([]);
    renderScreen(<UserAccessPage />, '/admin/user-access/:userId');
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect((put.mock.calls[0] as unknown[])[0]).toBe('/users/:userId/roles');
    expect(post.mock.calls.some((c) => c[0] === '/change-requests')).toBe(false);
  });
});
