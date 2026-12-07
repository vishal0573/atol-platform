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
});
