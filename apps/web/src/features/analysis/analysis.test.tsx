import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/features/dashboards/charts/lazy', () => ({
  HBarChart: ({ labels }: { labels: string[] }) => <div data-testid="hbar">{labels.join('|')}</div>,
  TrendLine: () => <div data-testid="trend" />,
}));
vi.mock('./charts/lazy', () => ({ SeasonalChart: () => <div data-testid="seasonal-canvas" /> }));
vi.mock('@/features/supply/ui', () => ({
  RouteSelect: () => <div />,
  VehicleTypeSelect: () => <div />,
  BranchSelect: () => <div />,
}));

import RateAnalysisPage from './RateAnalysisPage';

const exc = (o: object) => ({
  id: 'e1',
  placedAt: '2026-11-20T10:00:00Z',
  route: { id: 'r1', label: 'Mumbai - Pune' },
  vehicleType: { id: 'v1', name: '32 ft MXL' },
  vendor: { id: 'v', firm: 'Shree Roadlines' },
  branchId: 'b',
  imported: false,
  ratedPaise: 5_200_000,
  meanPaise: 4_000_000,
  stdPaise: 400_000,
  z: 3,
  direction: 'ABOVE',
  sample: 12,
  ...o,
});

function mount(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <RateAnalysisPage />
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  get.mockReset();
  useAuthStore.setState({
    me: {
      id: 'u',
      name: 'U',
      permissions: ['rates.analysis', 'rates.view'],
      fieldGroups: [],
    } as never,
    status: 'authenticated',
  });
});

describe('rate analysis', () => {
  it('lists exceptions with direction in words and an arrow, the rule and Indian-format rates', async () => {
    get.mockResolvedValue({
      data: {
        period: { from: '2025-12-01', to: '2026-12-04' },
        sigma: 2,
        minSample: 5,
        rule: '',
        data: [
          exc({}),
          exc({
            id: 'e2',
            direction: 'BELOW',
            z: -2.4,
            ratedPaise: 3_000_000,
            route: { id: 'r2', label: 'Delhi - Jaipur' },
          }),
        ],
        meta: { total: 2, page: 1, pageSize: 25, totalPages: 1 },
      },
    });
    mount('/?tab=exceptions');
    expect(await screen.findByText('Mumbai - Pune')).toBeInTheDocument();
    expect(screen.getByTestId('exc-ABOVE')).toHaveTextContent('Above usual (3.0');
    expect(screen.getByTestId('exc-BELOW')).toHaveTextContent('Below usual (2.4');
    expect(screen.getByText('₹52,000')).toBeInTheDocument();
    expect(screen.getByTestId('exception-rule')).toHaveTextContent(
      'more than 2 standard deviations',
    );
    expect(get).toHaveBeenCalledWith(
      '/rates/analysis/exceptions',
      expect.objectContaining({ params: expect.objectContaining({ sigma: 2 }) }),
    );
  });

  it('shows an empty state when nothing stands out', async () => {
    get.mockResolvedValue({
      data: {
        period: {},
        sigma: 2,
        minSample: 5,
        rule: '',
        data: [],
        meta: { total: 0, page: 1, pageSize: 25, totalPages: 1 },
      },
    });
    mount('/?tab=exceptions');
    expect(await screen.findByText(/No exceptions/)).toBeInTheDocument();
  });

  it('shows the seasonal table twin with the index', async () => {
    get.mockResolvedValue({
      data: {
        routeId: null,
        vehicleTypeId: null,
        from: '2025-01-01',
        months: [
          { month: '2026-01', avgPaise: 4_000_000, minPaise: 3_000_000, maxPaise: 5_000_000, n: 9 },
        ],
        seasonal: Array.from({ length: 12 }, (_, i) => ({
          month: i + 1,
          avgPaise: i === 0 ? 4_000_000 : null,
          n: i === 0 ? 9 : 0,
          index: i === 0 ? 108.5 : null,
          years: i === 0 ? [{ year: 2026, avgPaise: 4_000_000, n: 9 }] : [],
        })),
      },
    });
    mount('/');
    expect(await screen.findByTestId('seasonal-canvas')).toBeInTheDocument();
    fireEvent.click(screen.getAllByText('Table')[0] as HTMLElement);
    expect(await screen.findByText('108.5')).toBeInTheDocument();
    expect(screen.getAllByText('₹40,000').length).toBeGreaterThan(0);
  });

  it('is blocked without the rates permission (the figures are vendor rates)', () => {
    useAuthStore.setState({
      me: { id: 'u', name: 'U', permissions: ['rates.analysis'], fieldGroups: [] } as never,
      status: 'authenticated',
    });
    mount('/');
    expect(screen.getByText(/Access denied/)).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
