import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import dayjs from 'dayjs';
import { useAuthStore } from '@/stores/authStore';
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

import { BlacklistBadge } from './BlacklistBadge';
import { DetailDrawer } from './DetailDrawer';
import { requestSchema } from './RequestForm';
import type { BlacklistDetail } from './api';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });

const entry = (over: Partial<BlacklistDetail> = {}): BlacklistDetail => ({
  id: 'b1',
  entityType: 'VENDOR',
  entityId: 'v1',
  entityLabel: 'Maa Durga Logistics',
  kind: 'BLACKLIST',
  status: 'REQUESTED',
  reason: { id: 'r1', code: 'BACKOUT', label: 'Repeated back-outs', labelHi: null },
  remarks: 'Backed out three times',
  effectiveFrom: '2026-12-03T00:00:00Z',
  until: null,
  reviewOn: null,
  active: false,
  requestedBy: { id: 'e1', name: 'Mumbai Branch Manager' },
  approvedBy: null,
  createdAt: '2026-12-03T00:00:00Z',
  approvals: [
    {
      id: 'a1',
      type: 'BLACKLIST',
      status: 'PENDING',
      reason: 'Backed out three times',
      decisionNote: null,
      decidedAt: null,
      createdAt: '2026-12-03T00:00:00Z',
      requestedBy: { id: 'e1', name: 'Mumbai Branch Manager' },
      approver: null,
    },
  ],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['blacklist.view', 'blacklist.request', 'blacklist.approve']);
});

/** The newest Modal (the drawer is also a dialog role). */
const modal = () =>
  waitFor(() => {
    const m = [...document.querySelectorAll<HTMLElement>('.ant-modal')].at(-1);
    if (!m) throw new Error('no modal');
    return m;
  });

describe('blacklist approval', () => {
  it('reject needs a note; approve does not', async () => {
    get.mockResolvedValue({ data: entry() });
    post.mockResolvedValue({ data: {} });
    renderScreen(<DetailDrawer id="b1" onClose={() => undefined} />);
    expect(await screen.findByText('Repeated back-outs')).toBeInTheDocument();
    expect(screen.getAllByTestId('approval-item')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: /Reject$/ }));
    let dialog = await modal();
    await userEvent.click(
      within(dialog)
        .getAllByRole('button', { name: /Reject$/ })
        .at(-1) as HTMLElement,
    );
    expect(await within(dialog).findByText('This field is required.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Evidence is not enough');
    await userEvent.click(
      within(dialog)
        .getAllByRole('button', { name: /Reject$/ })
        .at(-1) as HTMLElement,
    );
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0]?.[0]).toBe('/blacklist/b1/reject');
    expect(post.mock.calls[0]?.[1]).toEqual({ note: 'Evidence is not enough' });

    await userEvent.click(screen.getByRole('button', { name: /Approve$/ }));
    dialog = await modal();
    await userEvent.click(
      within(dialog)
        .getAllByRole('button', { name: /Approve$/ })
        .at(-1) as HTMLElement,
    );
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1]?.[0]).toBe('/blacklist/b1/approve');
  });

  it('shows approval buttons only with blacklist.approve, and the status that allows them', async () => {
    asUser(['blacklist.view']);
    get.mockResolvedValue({ data: entry() });
    renderScreen(<DetailDrawer id="b1" onClose={() => undefined} />);
    await screen.findByText('Repeated back-outs');
    expect(screen.queryByTestId('entry-actions')).not.toBeInTheDocument();
  });

  it('an active entry offers reinstatement request, a pending reinstatement offers decide/keep', async () => {
    get.mockResolvedValue({ data: entry({ status: 'ACTIVE' }) });
    const first = renderScreen(<DetailDrawer id="b1" onClose={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Ask to reinstate' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve$/ })).not.toBeInTheDocument();
    first.unmount();
    get.mockResolvedValue({ data: entry({ status: 'REINSTATEMENT_REQUESTED' }) });
    renderScreen(<DetailDrawer id="b1" onClose={() => undefined} />);
    expect(
      await screen.findByRole('button', { name: 'Approve reinstatement' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep blocked' })).toBeInTheDocument();
  });
});

describe('request validation', () => {
  const base = {
    entityType: 'VENDOR' as const,
    entityId: 'v1',
    kind: 'BLACKLIST' as const,
    reasonCodeId: 'r1',
    remarks: 'Backed out',
  };
  it('a suspension needs an end date within 180 days', () => {
    expect(requestSchema.safeParse({ ...base, kind: 'SUSPENSION' }).success).toBe(false);
    const far = requestSchema.safeParse({
      ...base,
      kind: 'SUSPENSION',
      until: dayjs().add(200, 'day').format('YYYY-MM-DD'),
    });
    expect(far.success).toBe(false);
    expect(
      requestSchema.safeParse({
        ...base,
        kind: 'SUSPENSION',
        until: dayjs().add(30, 'day').format('YYYY-MM-DD'),
      }).success,
    ).toBe(true);
    expect(requestSchema.safeParse({ ...base, remarks: '  ' }).success).toBe(false);
  });
});

describe('blacklist badge', () => {
  it('shows only when the entity is blocked', async () => {
    get.mockResolvedValue({ data: { blocked: true, entryId: 'b1' } });
    const first = renderScreen(<BlacklistBadge entityType="VENDOR" entityId="v1" />);
    expect(await screen.findByTestId('blacklist-badge')).toBeInTheDocument();
    first.unmount();
    get.mockResolvedValue({ data: { blocked: false } });
    renderScreen(<BlacklistBadge entityType="VENDOR" entityId="v2" />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('blacklist-badge')).not.toBeInTheDocument();
  });
});
