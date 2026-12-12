import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

import { PlacementTokensPanel } from './PlacementTokensPanel';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u1', employeeId: 'e1', name: 'U', permissions },
    status: 'authenticated',
  });

const renderPanel = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AntdApp>
        <PlacementTokensPanel placementId="p1" />
      </AntdApp>
    </QueryClientProvider>,
  );

const rows = [
  {
    id: 't1',
    hint: 'ATOL-****-9XZ2',
    status: 'ISSUED',
    lineNo: 1,
    issuedAt: '2026-12-01',
    expiresAt: '2027-01-01',
  },
  {
    id: 't2',
    hint: 'ATOL-****-1AB2',
    status: 'CONSUMED',
    lineNo: 2,
    issuedAt: '2026-12-01',
    expiresAt: '2027-01-01',
  },
];

describe('PlacementTokensPanel', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('lists masked tokens, reveals one only after the eye is used, and issues missing tokens with an idempotency key', async () => {
    asUser(['placements.view', 'placements.confirm']);
    get.mockResolvedValue({ data: rows });
    post.mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith('/reveal') ? { token: 'ATOL-AAAA-BBBB' } : { issued: 1 },
      }),
    );
    renderPanel();
    expect(await screen.findByText('ATOL-****-9XZ2')).toBeInTheDocument();
    expect(screen.queryByText('ATOL-AAAA-BBBB')).not.toBeInTheDocument();
    // one eye: only the ISSUED token can be shown
    const eyes = screen.getAllByRole('button', { name: 'Show value' });
    expect(eyes).toHaveLength(1);
    fireEvent.click(eyes[0]!);
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Show' }));
    });
    expect(post).toHaveBeenCalledWith('/placements/p1/tokens/t1/reveal', {});
    expect((await screen.findByLabelText('Saved value')) as HTMLInputElement).toHaveValue(
      'ATOL-AAAA-BBBB',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Issue missing tokens/ }));
    });
    const call = post.mock.calls.find((c) => c[0] === '/placements/p1/tokens')!;
    expect(call[2].headers['Idempotency-Key']).toBeTruthy();
  });

  it('hides the issue button without placements.confirm and shows the empty state', async () => {
    asUser(['placements.view']);
    get.mockResolvedValue({ data: [] });
    renderPanel();
    expect(
      await screen.findByText('No token has been issued for this placement.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Issue missing tokens/ })).not.toBeInTheDocument();
  });
});
