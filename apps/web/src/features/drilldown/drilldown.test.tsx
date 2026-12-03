import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/features/dashboards/charts/lazy', () => ({
  HBarChart: ({
    labels,
    onSelect,
  }: {
    labels: string[];
    onSelect?: (i: number, s: number) => void;
  }) => (
    <div data-testid="hbar">
      {labels.map((l, i) => (
        <button key={l} type="button" onClick={() => onSelect?.(i, 0)}>
          {`bar:${l}`}
        </button>
      ))}
    </div>
  ),
  TrendLine: () => <div />,
}));
vi.mock('./charts/lazy', () => ({ HeatmapChart: () => <div data-testid="heat-canvas" /> }));
vi.mock('@/features/supply/ui', () => ({
  BranchSelect: () => <div />,
  VehicleTypeSelect: () => <div />,
}));

import DrillPage from './DrillPage';
import HeatmapPage from './HeatmapPage';
import TrendAlertsPage from './TrendAlertsPage';

const figs = (rec: number, conv: number, req: number, placed: number) => ({
  enquiries: {
    received: rec,
    converted: conv,
    conversionPct: rec ? Math.round((conv / rec) * 1000) / 10 : null,
  },
  placements: {
    requested: req,
    placed,
    failed: req - placed,
    successPct: req ? Math.round((placed / req) * 1000) / 10 : null,
  },
});
const delta = (abs: number | null, pct: number | null) => ({ abs, pct });
const drill = (level: string, rows: object[], extra: object = {}) => ({
  level,
  parent: { level: 'company', id: null, label: null },
  period: { preset: 'mtd', from: '2026-12-01', to: '2026-12-04' },
  total: figs(100, 30, 50, 40),
  rows,
  reconciliation: { ok: true },
  freshness: [{ name: 'x', refreshedAt: new Date().toISOString(), ageSec: 10 }],
  ...extra,
});
const zoneRows = [
  {
    key: 'z1',
    label: 'West',
    ...figs(60, 20, 30, 25),
    drill: { level: 'branch', params: { zoneId: 'z1' } },
  },
  {
    key: 'z2',
    label: 'North',
    ...figs(40, 10, 20, 15),
    drill: { level: 'branch', params: { zoneId: 'z2' } },
  },
];

function Where() {
  const l = useLocation();
  return <div data-testid="where">{`${l.pathname}${l.search}`}</div>;
}
function mount(ui: React.ReactNode, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/reports/drill" element={<DrillPage />} />
            <Route path="/reports/heatmap" element={ui} />
            <Route path="/reports/trend-alerts" element={ui} />
            <Route path="/reports/registers/:n" element={<div />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}
const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] } as never,
    status: 'authenticated',
  });

beforeEach(() => {
  get.mockReset();
  asUser(['analytics.advanced', 'rates.view']);
});

describe('drill-down', () => {
  it('goes zone to branch to executive in two clicks with breadcrumbs and the level in the URL', async () => {
    get.mockImplementation((_u: string, c: { params: Record<string, string> }) => {
      const lvl = c.params['level'];
      if (lvl === 'branch')
        return Promise.resolve({
          data: drill(
            'branch',
            [
              {
                key: 'b1',
                label: 'Mumbai',
                ...figs(40, 15, 20, 18),
                drill: { level: 'executive', params: { branchId: 'b1' } },
              },
            ],
            {
              parent: { level: 'zone', id: 'z1', label: 'West' },
            },
          ),
        });
      if (lvl === 'executive')
        return Promise.resolve({
          data: drill(
            'executive',
            [
              {
                key: 'e1',
                label: 'Asha',
                ...figs(10, 4, 5, 4),
                drill: { register: 'enquiries', params: { ownerId: 'e1' } },
              },
            ],
            {
              parent: { level: 'branch', id: 'b1', label: 'Mumbai' },
            },
          ),
        });
      return Promise.resolve({ data: drill('zone', zoneRows) });
    });
    mount(<div />, '/reports/drill');
    fireEvent.click(await screen.findByText('West')); // click 1: zone -> branches
    fireEvent.click(await screen.findByText('Mumbai')); // click 2: branch -> executives
    expect(await screen.findByText('Asha')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('level=executive');
    expect(screen.getByTestId('where')).toHaveTextContent('branchId=b1');
    const crumbs = screen.getByTestId('drill-crumbs');
    expect(within(crumbs).getByText('Company')).toBeInTheDocument();
    expect(within(crumbs).getByText('West')).toBeInTheDocument();
    expect(within(crumbs).getByText('Mumbai')).toBeInTheDocument();
    // back up one level through the breadcrumb
    fireEvent.click(within(crumbs).getByText('West'));
    expect(await screen.findByText('Mumbai')).toBeInTheDocument();
  });

  it('says in words that totals reconcile, and warns when they do not', async () => {
    get.mockResolvedValue({ data: drill('zone', zoneRows) });
    mount(<div />, '/reports/drill');
    expect(await screen.findByTestId('reconciliation')).toHaveTextContent('Totals match');
  });

  it('warns in words when the figures do not add up', async () => {
    get.mockResolvedValue({ data: drill('zone', zoneRows, { reconciliation: { ok: false } }) });
    mount(<div />, '/reports/drill');
    expect(await screen.findByTestId('reconciliation')).toHaveTextContent('do not match');
  });

  it('compares two periods side by side with arrows and words for the change', async () => {
    const cmp = {
      ...figs(80, 20, 40, 30),
      delta: {
        enquiriesReceived: delta(20, 25),
        conversionPct: delta(5, 20),
        placementsRequested: delta(10, 25),
        placementsPlaced: delta(10, 33.3),
        successPct: delta(-4, -5),
      },
    };
    get.mockResolvedValue({
      data: drill('zone', zoneRows, {
        compare: { from: '2026-11-01', to: '2026-11-04', mode: 'previous' },
        total: { ...figs(100, 30, 50, 40), comparison: cmp },
      }),
    });
    mount(<div />, '/reports/drill?compare=previous');
    const panel = await screen.findByTestId('compare-panel');
    expect(within(panel).getAllByText('This period').length).toBeGreaterThan(0);
    expect(within(panel).getAllByText('Compared with').length).toBeGreaterThan(0);
    expect(within(panel).getAllByText(/01-Dec-2026 - 04-Dec-2026/).length).toBeGreaterThan(0);
    expect(within(panel).getAllByText(/01-Nov-2026 - 04-Nov-2026/).length).toBeGreaterThan(0);
    expect(within(panel).getAllByTestId('delta-up').length).toBe(4);
    expect(within(panel).getByTestId('delta-down')).toHaveTextContent('-4 pts');
    expect(within(panel).getAllByText(/\+25%/).length).toBe(2);
  });
});

describe('heatmap', () => {
  const heat = {
    kind: 'volume',
    unit: 'lines',
    months: ['2026-10', '2026-11'],
    routes: [
      { id: 'r1', label: 'Mumbai - Pune', lines: 12 },
      { id: 'r2', label: 'Delhi - Jaipur', lines: 3 },
    ],
    data: [
      [0, 0, 5],
      [1, 0, 7],
      [1, 1, 3],
    ],
    cells: [],
    min: 3,
    max: 7,
  };
  it('has a table twin with every cell value, and a dash where a route had no trips', async () => {
    get.mockResolvedValue({ data: heat });
    mount(<HeatmapPage />, '/reports/heatmap');
    expect(await screen.findByTestId('heat-canvas')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Table'));
    const table = await screen.findByRole('table', { name: 'Trips per month' });
    const rows = within(table).getAllByRole('row');
    const pune = rows.find((r) => r.textContent?.includes('Mumbai - Pune')) as HTMLElement;
    expect(within(pune).getByText('5')).toBeInTheDocument();
    expect(within(pune).getByText('7')).toBeInTheDocument();
    const jaipur = rows.find((r) => r.textContent?.includes('Delhi - Jaipur')) as HTMLElement;
    expect(within(jaipur).getByText('\u2014')).toBeInTheDocument();
    expect(screen.getByTestId('chart-summary')).toHaveTextContent('2 routes over 2 months');
  });

  it('asks for a vehicle type before the rate view and never calls the API without it', async () => {
    mount(<HeatmapPage />, '/reports/heatmap?kind=rate');
    expect(
      await screen.findByText(/Choose a vehicle type to see average rates/),
    ).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('hides the rate view from people without rates.view', async () => {
    asUser(['analytics.advanced']);
    get.mockResolvedValue({ data: heat });
    mount(<HeatmapPage />, '/reports/heatmap?kind=rate');
    await screen.findByTestId('heat-canvas');
    expect(screen.queryByText('Average rate')).toBeNull();
    expect(get).toHaveBeenCalledWith(
      '/analytics/heatmap',
      expect.objectContaining({ params: expect.objectContaining({ kind: 'volume' }) }),
    );
  });
});

describe('trend alerts', () => {
  it('lists alerts with direction in words and shows settings read-only without analytics.config', async () => {
    get.mockImplementation((u: string) =>
      Promise.resolve({
        data: u.endsWith('/config')
          ? {
              enabled: true,
              thresholdPct: 10,
              windowDays: 30,
              baselineDays: 90,
              minSamples: 3,
              roles: ['MD'],
            }
          : {
              data: [
                {
                  id: 'a1',
                  day: '2026-12-03',
                  route: { id: 'r', label: 'Mumbai - Pune' },
                  vehicleType: { id: 'v', name: '32 ft' },
                  direction: 'UP',
                  changePct: 12.5,
                  thresholdPct: 10,
                  sample: { recent: 8, baseline: 20 },
                  recentAvgPaise: 4_500_000,
                  baselineAvgPaise: 4_000_000,
                },
              ],
            },
      }),
    );
    mount(<TrendAlertsPage />, '/reports/trend-alerts');
    expect(await screen.findByTestId('alert-UP')).toHaveTextContent('Up 12.5%');
    expect(await screen.findByTestId('trend-config')).toHaveTextContent('10%');
    expect(screen.queryByText('Change settings')).toBeNull();
    expect(screen.getByText(/Only people with analytics settings access/)).toBeInTheDocument();
  });
});
