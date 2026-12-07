import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { RecordHistoryPanel } from './RecordHistory';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

const row = {
  id: 'a1',
  at: '2026-12-03T09:51:22.006Z',
  actorId: 'u1',
  actorName: 'Asha Rao',
  actorRole: 'BRANCH_MANAGER',
  action: 'UPDATE',
  entity: 'Vendor',
  entityId: 'v1',
  branchId: null,
  branchName: null,
  before: {},
  after: {},
  reason: null,
  ip: null,
  device: null,
  requestId: null,
  diff: [
    { field: 'status', before: 'ACTIVE', after: 'BLOCKED' },
    { field: 'clientRatePaise', masked: true },
  ],
};

describe('RecordHistoryPanel', () => {
  beforeEach(() => get.mockReset());

  it('lists the changes of one record and masks confidential values', async () => {
    get.mockResolvedValue({ data: { data: [row], meta: { nextCursor: null, limit: 20 } } });
    renderWithProviders(<RecordHistoryPanel entity="Vendor" id="v1" />);
    expect(await screen.findByText('BLOCKED')).toBeInTheDocument();
    expect(screen.getByText(/Asha Rao/)).toBeInTheDocument();
    expect(screen.getAllByTestId('lock-badge').length).toBeGreaterThan(0);
    expect(get).toHaveBeenCalledWith('/audit/records/Vendor/v1', {
      params: { limit: 20, cursor: undefined },
    });
  });

  it('shows an empty state when nothing was recorded', async () => {
    get.mockResolvedValue({ data: { data: [], meta: { nextCursor: null, limit: 20 } } });
    renderWithProviders(<RecordHistoryPanel entity="Vendor" id="v1" />);
    expect(await screen.findByText('No changes recorded for this record yet.')).toBeInTheDocument();
  });
});
