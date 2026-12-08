import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as RouterDom from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';
import type { Employee } from './api';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
const navigate = vi.fn();
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof RouterDom>()),
  useNavigate: () => navigate,
}));

import { DeactivateButton } from './DeactivateEmployee';

const employee = { id: 'e-md', name: 'Asha Rao' } as unknown as Employee;

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: {
      id: 'u',
      name: 'U',
      permissions: [],
      roles: [{ code: 'ADMIN', name: 'ADMIN', dataScope: 'COMPANY' }],
    },
    status: 'authenticated',
  });
  get.mockResolvedValue({
    data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } },
  });
});

describe('employee exit', () => {
  it('explains why the last active MD or Director cannot be marked as exited (D-103)', async () => {
    post.mockRejectedValue(
      new AppError({
        status: 409,
        code: 'INVALID_STATE_TRANSITION',
        params: { entity: 'User', action: 'deactivate', reason: 'LAST_APPROVER' },
      }),
    );
    renderScreen(<DeactivateButton employee={employee} />);
    await userEvent.click(screen.getByRole('button', { name: /deactivate|exit/i }));
    const dialog = await screen.findByRole('dialog');
    const buttons = dialog.querySelectorAll('button.ant-btn-dangerous');
    await userEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(await screen.findByRole('alert')).toHaveTextContent('last active MD or Director');
    expect(navigate).not.toHaveBeenCalled();
  });
});
