import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const put = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    put: (...a: unknown[]) => put(...a),
    patch: vi.fn(),
    post: vi.fn(),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import RoleDetailPage from './RoleDetailPage';

const role = {
  id: 'r1',
  code: 'OPS_EXEC',
  name: 'Operations Executive',
  description: null,
  dataScope: 'BRANCH',
  isSystem: false,
  isActive: true,
  permissionCount: 1,
  fieldGroupCount: 0,
  userCount: 3,
  permissions: ['org.view'],
  fieldGroups: [],
};
const perms = [
  { code: 'org.view', module: 'org', action: 'view', description: null },
  { code: 'org.manage', module: 'org', action: 'manage', description: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'A', permissions: ['access.roles'] },
    status: 'authenticated',
  });
  get.mockImplementation((url: string) =>
    Promise.resolve({
      data:
        url === '/permissions' ? { data: perms } : url === '/field-groups' ? { data: [] } : role,
    }),
  );
});

describe('RoleDetailPage', () => {
  it('saves permissions and shows the affected user count', async () => {
    put.mockResolvedValue({
      data: {
        roleId: 'r1',
        codes: ['org.manage', 'org.view'],
        added: ['org.manage'],
        removed: [],
        affectedUsers: 3,
      },
    });
    renderScreen(<RoleDetailPage />, '/admin/roles/r1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Permissions' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Manage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect((put.mock.calls[0] as unknown[])[1]).toEqual({ codes: ['org.manage', 'org.view'] });
    expect(await screen.findByText(/3 people are affected/)).toBeInTheDocument();
  });

  it('shows the localised message for a protected system role', async () => {
    put.mockRejectedValue(new AppError({ status: 409, code: 'SYSTEM_ROLE_PROTECTED' }));
    renderScreen(<RoleDetailPage />, '/admin/roles/r1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Permissions' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Manage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This is a system role.');
  });
});
