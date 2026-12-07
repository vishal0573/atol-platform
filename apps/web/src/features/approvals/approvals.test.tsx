import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import { useAuthStore } from '@/stores/authStore';
import ApprovalsPage from './ApprovalsPage';

const item = (over: Record<string, unknown> = {}) => ({
  key: 'COSTLIER_SELECTION:a1',
  type: 'COSTLIER_SELECTION',
  entityId: 'a1',
  title: 'Maa Durga / PLC-2026-0042',
  subtype: 'PLACEMENT',
  requestedByName: 'Mumbai Executive',
  requestedAt: '2026-12-05T04:00:00Z',
  note: 'Only vendor with a covered body',
  approvePath: '/approvals/a1/approve',
  rejectPath: '/approvals/a1/reject',
  reasonRequiredOnReject: true,
  detail: { variancePct: 30 },
  ...over,
});

describe('ApprovalsPage', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    post.mockResolvedValue({ data: { status: 'APPROVED' } });
  });

  it('lists the two new kinds with their details and the decision buttons', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          item(),
          item({
            key: 'DEADLINE_EXTENSION:a2',
            type: 'DEADLINE_EXTENSION',
            entityId: 'a2',
            title: 'ENQ-2026-0007',
            reasonRequiredOnReject: false,
            detail: { requestedDeadlineAt: '2026-12-07T10:00:00Z' },
          }),
        ],
        meta: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
      },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('Maa Durga / PLC-2026-0042')).toBeInTheDocument();
    expect(screen.getByText('ENQ-2026-0007')).toBeInTheDocument();
    expect(screen.getByText(/30% above the cheapest quote/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Approve/ })).toHaveLength(2);
  });

  it('shows the empty state', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('Nothing is waiting for your decision')).toBeInTheDocument();
  });

  it('a costlier selection cannot be rejected without a reason, then posts to the server path', async () => {
    get.mockResolvedValue({
      data: { data: [item()], meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 } },
    });
    renderScreen(<ApprovalsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Reject/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) =>
        /Reject/.test(b.textContent ?? ''),
      )!,
    );
    expect(await screen.findByText(/Enter at least 5 characters/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(dialog.querySelector('textarea')!, 'Take the cheaper quote');
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) =>
        /Reject/.test(b.textContent ?? ''),
      )!,
    );
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/approvals/a1/reject',
        { note: 'Take the cheaper quote' },
        expect.anything(),
      ),
    );
  });

  it('approving needs no reason and posts the approve path', async () => {
    get.mockResolvedValue({
      data: {
        data: [item({ type: 'DEADLINE_EXTENSION', reasonRequiredOnReject: false })],
        meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
      },
    });
    renderScreen(<ApprovalsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Approve/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) =>
        /Approve/.test(b.textContent ?? ''),
      )!,
    );
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/approvals/a1/approve', {}, expect.anything()),
    );
  });

  it('shows an error state with retry when the list fails', async () => {
    get.mockRejectedValue(new Error('boom'));
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByRole('button', { name: /Try again|Retry/i })).toBeInTheDocument();
  });

  it('shows an administrative change with its diff and asks for a reason to reject', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          item({
            key: 'CHANGE_REQUEST:c1',
            type: 'CHANGE_REQUEST',
            entityId: 'c1',
            title: 'Branch Manager',
            subtype: 'ROLE_PERMISSIONS',
            note: 'Give the team the escalate right',
            detail: {
              kind: 'ROLE_PERMISSIONS',
              diff: [
                { field: 'added', after: ['tasks.escalate'] },
                { field: 'removed', before: ['quotes.late'] },
              ],
            },
          }),
          item({
            key: 'CHANGE_REQUEST:c2',
            type: 'CHANGE_REQUEST',
            entityId: 'c2',
            title: 'tasks.manualEscalationsPerHour',
            subtype: 'SETTING',
            detail: {
              kind: 'SETTING',
              diff: [{ field: 'tasks.manualEscalationsPerHour', before: 3, after: 7 }],
              stale: 'NO_CHANGE',
            },
          }),
        ],
        meta: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
      },
    });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('tasks.escalate')).toBeInTheDocument();
    expect(screen.getByText('quotes.late')).toBeInTheDocument();
    expect(screen.getAllByText('Role permissions').length).toBeGreaterThan(0);
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText(/Already in force/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /Reject/ })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: /^Reject$/ }));
    await waitFor(() => expect(post).not.toHaveBeenCalled());
  });

  it('lists my own requests with their outcome and lets me withdraw a pending one', async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/approvals/mine'
            ? [
                {
                  id: 'm1',
                  type: 'CHANGE_REQUEST',
                  entityType: 'ZONE_UPDATE',
                  entityId: 'z1',
                  status: 'PENDING',
                  reason: 'Better name',
                  decisionNote: null,
                  requestedAt: '2026-12-05T04:00:00Z',
                  decidedAt: null,
                  title: 'North',
                  detail: {
                    kind: 'ORG_STRUCTURE',
                    diff: [{ field: 'name', before: 'North', after: 'North One' }],
                  },
                },
                {
                  id: 'm2',
                  type: 'CHANGE_REQUEST',
                  entityType: 'LEVEL_RENAME',
                  entityId: 'l1',
                  status: 'REJECTED',
                  reason: 'Rename',
                  decisionNote: 'Keep the old name',
                  requestedAt: '2026-12-04T04:00:00Z',
                  decidedAt: '2026-12-05T04:00:00Z',
                  title: 'Executive',
                  detail: { kind: 'ORG_LEVELS', diff: [] },
                },
              ]
            : { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } },
      }),
    );
    useAuthStore.setState({ me: { canDecideApprovals: false } as never });
    renderScreen(<ApprovalsPage />);
    expect(await screen.findByText('North One')).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
    expect(screen.getByText(/Keep the old name/)).toBeInTheDocument();
    // a user who decides nothing gets no decision tab
    expect(screen.queryByText('Waiting for my decision')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Withdraw/ }));
    await userEvent.click((await screen.findAllByRole('button', { name: /Withdraw/ })).at(-1)!);
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/approvals/m1/cancel', {}, expect.anything()),
    );
    useAuthStore.setState({ me: null });
  });
});
