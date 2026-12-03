import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
// canvas charts do not run in jsdom
vi.mock('./TrendChart', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  TrendChart: ({ points }: { points: unknown[] }) => (
    <div data-testid="trend">{points.length} points</div>
  ),
}));

import RatesPage from './RatesPage';

const stats = (n: number, avg: number) => ({
  n,
  avgPaise: avg,
  minPaise: avg - 100_000,
  maxPaise: avg + 100_000,
  medianPaise: avg,
  lowSample: n < 5,
});

const bench = {
  empty: false,
  last: { ratePaise: 1_700_000, placedAt: '2026-11-30T10:00:00Z', old: false },
  mtd: stats(2, 1_700_000),
  previousMonth: stats(3, 1_650_000),
  mtdVsPreviousMonthPct: 3.03,
  m1: stats(3, 1_683_333),
  m3: stats(4, 1_725_000),
  m6: stats(5, 1_700_000),
  m12: stats(7, 1_690_000),
  sameMonthLastYear: null,
  sampleSize: 7,
  lowSample: false,
};

const histRow = (id: string, placedAt: string, rate: number) => ({
  id,
  placedAt,
  ratePaise: rate,
  qty: 1,
  sourceVehicle: 'BROKER',
  isInternal: false,
  route: { id: 'r1', origin: { name: 'Mumbai' }, destination: { name: 'Pune' } },
  vehicleType: { id: 'v1', name: '14ft' },
  vendor: { id: 'x', firm: 'Maa Durga Logistics' },
  placement: { id: 'p', number: 'PLC-DEMO-H01' },
});

function mount(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      {
        path: '/rates',
        element: (
          <AntdApp>
            <RatesPage />
          </AntdApp>
        ),
      },
    ],
    {
      initialEntries: [url],
    },
  );
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['rates.view'], fieldGroups: [] },
    status: 'authenticated',
  });
  get.mockImplementation((url: string) => {
    if (url === '/rates/benchmark') return Promise.resolve({ data: bench });
    if (url === '/rates/history')
      return Promise.resolve({
        data: {
          data: [
            histRow('a', '2026-11-30T10:00:00Z', 1_700_000),
            histRow('b', '2026-10-24T10:00:00Z', 1_800_000),
          ],
          meta: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
        },
      });
    return Promise.resolve({
      data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } },
    });
  });
});

describe('rate history', () => {
  it('asks for a route and a vehicle type before showing a benchmark', async () => {
    mount('/rates');
    expect(await screen.findByTestId('pick-both')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith('/rates/benchmark', expect.anything());
  });

  it('shows benchmark tiles with sample size and low-sample flag, the trend and the table', async () => {
    mount('/rates?routeId=r1&vehicleTypeId=v1');
    const tiles = await screen.findByTestId('bench-tiles');
    expect(within(tiles).getByTestId('tile-last')).toHaveTextContent('₹17,000');
    expect(within(tiles).getByTestId('tile-m3')).toHaveTextContent('₹17,250');
    expect(within(tiles).getByTestId('tile-m3')).toHaveTextContent('n = 4');
    expect(within(tiles).getByTestId('tile-m3')).toHaveTextContent('Few trips');
    expect(within(tiles).getByTestId('tile-m12')).not.toHaveTextContent('Few trips');
    expect(await screen.findByTestId('trend')).toHaveTextContent('2 points');
    expect(screen.getByTestId('trend-summary')).toHaveTextContent('Average rate went from');
    expect((await screen.findAllByText(/Maa Durga Logistics/)).length).toBeGreaterThan(0);
  });

  it('shows an explicit empty state when there is no history', async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/rates/benchmark'
            ? { ...bench, empty: true, last: null }
            : { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 } },
      }),
    );
    mount('/rates?routeId=r1&vehicleTypeId=v1');
    expect(await screen.findByTestId('bench-empty')).toBeInTheDocument();
  });
});
