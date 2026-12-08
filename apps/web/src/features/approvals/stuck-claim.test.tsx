import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import ApprovalsPage from './ApprovalsPage';

const item = (id: string, detail: object) => ({
  key: `CHANGE_REQUEST:${id}`,
  type: 'CHANGE_REQUEST',
  entityId: id,
  title: `setting-${id}`,
  subtype: 'SETTING',
  requestedByName: 'MD',
  requestedAt: '2026-12-01T10:00:00.000Z',
  note: null,
  approvePath: `/approvals/${id}/approve`,
  rejectPath: `/approvals/${id}/reject`,
  reasonRequiredOnReject: true,
  detail: { kind: 'SETTING', diff: [], ...detail },
});

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'a', name: 'A', permissions: [], canDecideApprovals: true },
    status: 'authenticated',
  });
  post.mockResolvedValue({ data: {} });
});

describe('approvals inbox: truncated list and stuck claims', () => {
  it('says "Showing the newest N" when the server cut a source', async () => {
    get.mockResolvedValue({
      data: {
        data: [item('1', {})],
        meta: { page: 1, pageSize: 25, total: 1, totalPages: 1, truncated: true, limit: 100 },
      },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByTestId('approvals-truncated')).toHaveTextContent('newest 100');
  });

  it('shows no notice for a complete list', async () => {
    get.mockResolvedValue({
      data: {
        data: [item('1', {})],
        meta: { page: 1, pageSize: 25, total: 1, totalPages: 1, truncated: false, limit: 100 },
      },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('setting-1')).toBeInTheDocument();
    expect(screen.queryByTestId('approvals-truncated')).toBeNull();
  });

  it('a stuck claim gets a release button that warns about history and needs a reason', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          item('stuck', { stuck: true, claimedSince: '2026-12-01T10:00:00.000Z' }),
          item('fresh', { stuck: false, claimedSince: '2026-12-01T10:00:00.000Z' }),
        ],
        meta: { page: 1, pageSize: 25, total: 2, totalPages: 1, truncated: false, limit: 100 },
      },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('setting-fresh')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: /Release claim/ });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('may already have been applied');
    expect(dialog).toHaveTextContent('history');
    const ok = () => screen.getAllByRole('button', { name: /Release claim/ }).pop()!;
    await userEvent.click(ok());
    expect(post).not.toHaveBeenCalled(); // reason is mandatory
    await userEvent.type(dialog.querySelector('textarea')!, 'Checked the record, not applied');
    await userEvent.click(ok());
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]).toEqual([
      '/approvals/stuck/release-claim',
      { reason: 'Checked the record, not applied' },
    ]);
  });
});
