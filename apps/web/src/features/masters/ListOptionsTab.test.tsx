import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { renderWithProviders } from '@/test/utils';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), request: vi.fn(), patch: vi.fn() },
}));

import ListOptionsTab from './ListOptionsTab';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });

const row = (over: object) => ({
  id: 'id1',
  listKey: 'DOC_TYPE',
  code: 'RC',
  label: 'RC',
  labelHi: 'RC',
  sortOrder: 10,
  isActive: true,
  isSystem: true,
  kind: 'open',
  ...over,
});

function serve(rows: object[], error = false) {
  get.mockImplementation(async (url: string) => {
    if (url === '/list-options/lists')
      return {
        data: [
          { key: 'PRIORITY', kind: 'fixed', active: 3, inactive: 0, total: 3 },
          { key: 'DOC_TYPE', kind: 'open', active: 2, inactive: 0, total: 2 },
        ],
      };
    if (url === '/list-options') {
      if (error) throw new Error('boom');
      return {
        data: { data: rows, meta: { page: 1, pageSize: 25, total: rows.length, totalPages: 1 } },
      };
    }
    throw new Error(`unexpected ${url}`);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['masters.view', 'masters.manage']);
});

describe('ListOptionsTab', () => {
  it('fixed list: shows the fixed note, allows edit, offers no add or deactivate', async () => {
    serve([row({ id: 'p1', listKey: 'PRIORITY', code: 'NORMAL', label: 'Normal', kind: 'fixed' })]);
    renderWithProviders(<ListOptionsTab />);
    expect(await screen.findByText(/values of this list are fixed/i)).toBeInTheDocument();
    expect(await screen.findByText('Normal')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Edit' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Add value' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
  });

  it('open list: add and deactivate are available to a manager', async () => {
    serve([row({}), row({ id: 'id2', code: 'KYC', label: 'KYC' })]);
    renderWithProviders(<ListOptionsTab />, '/?list=DOC_TYPE');
    expect(await screen.findByRole('button', { name: /Add value/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Deactivate' }).length).toBe(2),
    );
    expect(screen.queryByText(/values of this list are fixed/i)).toBeNull();
  });

  it('read-only for masters.view: no add, edit or deactivate', async () => {
    asUser(['masters.view']);
    serve([row({})]);
    renderWithProviders(<ListOptionsTab />, '/?list=DOC_TYPE');
    expect(await screen.findAllByText('RC')).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Add value/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows an error with retry when the values cannot be loaded', async () => {
    serve([], true);
    renderWithProviders(<ListOptionsTab />, '/?list=DOC_TYPE');
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('shows the empty state for a list with no values', async () => {
    serve([]);
    renderWithProviders(<ListOptionsTab />, '/?list=DOC_TYPE');
    await waitFor(() => expect(get).toHaveBeenCalledWith('/list-options', expect.anything()));
    expect(await screen.findByRole('button', { name: /Add value/ })).toBeInTheDocument();
  });
});

describe('moved (Lists tab arrows)', () => {
  it('swaps a value with its neighbour and refuses moves past either end', async () => {
    const { moved } = await import('./ListOptionsTab');
    expect(moved(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 'a', -1)).toBeNull();
    expect(moved(['a', 'b', 'c'], 'c', 1)).toBeNull();
    expect(moved(['a'], 'x', 1)).toBeNull();
  });
});
