import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { AxiosError } from 'axios';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { EscalationsToMe, RedItems } from './sections';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: vi.fn() },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
// canvas charts do not run in jsdom: one button per bar so the drill (click on a bar) can be tested
vi.mock('./charts/lazy', () => ({
  HBarChart: ({
    labels,
    targets,
    onSelect,
  }: {
    labels: string[];
    targets?: { text: string }[];
    onSelect?: (i: number, s: number) => void;
  }) => (
    <div data-testid="hbar">
      {labels.map((l, i) => (
        <button key={l} type="button" onClick={() => onSelect?.(i, 0)}>
          {`bar:${l}`}
        </button>
      ))}
      {targets?.map((t) => (
        <span key={t.text}>{`tick:${t.text}`}</span>
      ))}
    </div>
  ),
  TrendLine: () => <div data-testid="trend" />,
}));
vi.mock('@/features/supply/ui', () => ({
  BranchSelect: () => <div data-testid="branch-select" />,
}));

import DashboardPage from './DashboardPage';
import FunnelsPage from './FunnelsPage';

const drill = (register: string, params: Record<string, string>) => ({ register, params });
const stage = (key: string, count: number, p: number | null, parent: string | null) => ({
  key,
  count,
  parent,
  pctOfParent: p,
  pctOfTotal: p,
  drill: drill('enquiries', { from: '2026-12-01', to: '2026-12-04', stage: key }),
});
const enquiryFunnel = {
  counts: { received: 100, goodRate: 80, rateSentInTime: 60, rateNotUpdated: 10, converted: 24 },
  stages: [
    stage('received', 100, null, null),
    stage('goodRate', 80, 80, 'received'),
    stage('rateSentInTime', 60, 75, 'goodRate'),
    stage('rateNotUpdated', 10, 12.5, 'goodRate'),
    stage('converted', 24, 24, 'received'),
  ],
  rates: { conversionPct: 24, rateSentInTimePct: 75, rateNotUpdatedPct: 12.5 },
  targets: {
    conversion: { targetPct: 30, actualPct: 24, status: 'RED', gapPct: -6 },
    rateSentInTime: { targetPct: 70, actualPct: 75, status: 'GREEN', gapPct: 5 },
  },
};

const dashboard = (over: object = {}) => ({
  kind: 'md',
  generatedAt: new Date().toISOString(),
  period: { preset: 'mtd', from: '2026-12-01', to: '2026-12-04' },
  scope: { level: 'COMPANY', company: true, branches: 3 },
  tiles: [
    {
      id: 'enquiry_conversion',
      value: 24,
      unit: 'pct',
      status: 'RED',
      target: { targetPct: 30, status: 'RED', gapPct: -6 },
      drill: drill('enquiries', { from: '2026-12-01', to: '2026-12-04', stage: 'converted' }),
    },
    {
      id: 'open_enquiries',
      value: 128,
      unit: 'count',
      drill: drill('enquiries', { status: 'POSTED,QUOTING' }),
    },
    { id: 'message_cost', value: 12_345_600, unit: 'paise' },
    {
      id: 'placement_success',
      value: 80,
      unit: 'pct',
      status: 'GREEN',
      target: { targetPct: 75, status: 'GREEN', gapPct: 5 },
    },
  ],
  sections: { enquiryFunnel },
  redItems: [],
  notes: [],
  ...over,
});

function Where() {
  const l = useLocation();
  return <div data-testid="where">{`${l.pathname}${l.search}`}</div>;
}

function mount(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/dashboards/:kind" element={<DashboardPage />} />
            <Route path="/reports/funnels" element={<FunnelsPage />} />
            <Route path="/reports/registers/:name" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  get.mockReset();
  useAuthStore.setState({
    me: {
      id: 'u',
      name: 'U',
      permissions: ['dashboards.view', 'analytics.funnels'],
      fieldGroups: [],
    },
    status: 'authenticated',
  });
  get.mockImplementation(() => Promise.resolve({ data: dashboard() }));
});

describe('role dashboard', () => {
  it('shows KPI tiles with a target marker: tick, icon and words, never colour alone', async () => {
    mount('/');
    const tile = await screen.findByTestId('tile-enquiry_conversion');
    expect(within(tile).getByTestId('tile-value-enquiry_conversion')).toHaveTextContent('24%');
    const marker = within(tile).getByTestId('target-enquiry_conversion');
    expect(marker).toHaveAttribute('data-target-status', 'RED');
    expect(marker).toHaveTextContent('below target 30%');
    expect(within(marker).getByTestId('target-tick')).toBeInTheDocument();
    const ok = screen.getByTestId('target-placement_success');
    expect(ok).toHaveAttribute('data-target-status', 'GREEN');
    expect(ok).toHaveTextContent('target 75% met');
    // a tile without a target has no marker
    expect(within(screen.getByTestId('tile-open_enquiries')).queryByTestId(/^target-/)).toBeNull();
  });

  it('formats money in Indian grouping and counts with Indian digits', async () => {
    mount('/');
    expect(await screen.findByTestId('tile-value-message_cost')).toHaveTextContent('₹1.23 L');
    expect(screen.getByTestId('tile-value-message_cost')).toHaveAttribute('title', '₹1,23,456.00');
  });

  it('tile links to the register with the same filters', async () => {
    mount('/');
    const link = await screen.findByRole('link', { name: /open enquiries/i });
    expect(link).toHaveAttribute('href', '/reports/registers/enquiries?status=POSTED%2CQUOTING');
  });

  it('drills from a funnel bar to the register pre-filtered (filters in the URL)', async () => {
    mount('/');
    fireEvent.click(await screen.findByRole('button', { name: 'bar:Converted' }));
    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/reports/registers/enquiries?from=2026-12-01&to=2026-12-04&stage=converted',
    );
  });

  it('draws the target as a tick on the funnel and offers the table twin with list links', async () => {
    mount('/');
    expect(await screen.findByText('tick:Target 30%')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Table'));
    const rows = await screen.findAllByRole('link', { name: 'View list' });
    expect(rows.length).toBeGreaterThanOrEqual(5);
  });

  it('shows the data-as-of indicator and flags old data in words', async () => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: dashboard({ generatedAt: new Date(Date.now() - 3 * 3600_000).toISOString() }),
      }),
    );
    mount('/');
    expect(await screen.findByTestId('data-as-of')).toHaveTextContent(
      /Data as of .*may be out of date/,
    );
  });

  it('shows only the widgets the API returned (no cost / margin block for this role)', async () => {
    mount('/');
    await screen.findByTestId('dashboard');
    expect(screen.queryByTestId('sec-cost')).toBeNull();
    expect(screen.queryByTestId('sec-variance')).toBeNull();
  });

  it('sends the period and branch from the URL to the API', async () => {
    mount('/?period=last7&branchId=b1');
    await screen.findByTestId('dashboard');
    expect(get).toHaveBeenCalledWith('/dashboards', {
      params: { period: 'last7', branchId: 'b1' },
    });
  });

  it('shows a permission-denied state on 403 and an error with retry on failure', async () => {
    get.mockRejectedValueOnce(
      new AxiosError('no', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 403,
        data: { status: 403, code: 'FORBIDDEN', type: 't', title: 'x', detail: 'x' },
      } as never),
    );
    mount('/');
    expect(await screen.findByText(/do not have access/i)).toBeInTheDocument();
  });

  it('error state offers Retry', async () => {
    get.mockRejectedValueOnce(new Error('boom'));
    mount('/');
    const retry = await screen.findByRole('button', { name: /try again/i });
    fireEvent.click(retry);
    expect(await screen.findByTestId('dashboard')).toBeInTheDocument();
  });
});

describe('funnels report', () => {
  beforeEach(() => {
    get.mockImplementation((url: string) => {
      const base = {
        period: { preset: 'mtd', from: '2026-12-01', to: '2026-12-04' },
        note: 'n',
        unit: 'x',
        freshness: [{ name: 'mv', refreshedAt: new Date().toISOString(), ageSec: 5 }],
      };
      if (url === '/analytics/funnel/enquiries')
        return Promise.resolve({
          data: { ...base, groupBy: 'none', total: enquiryFunnel, data: [] },
        });
      if (url === '/analytics/funnel/placements')
        return Promise.resolve({
          data: {
            ...base,
            groupBy: 'none',
            total: {
              counts: { placed: 8 },
              stages: [
                { key: 'placed', count: 8, drill: drill('placements', { stage: 'placed' }) },
              ],
              success: { unit: 'placements', success: 8, decided: 10, ratePct: 80 },
              target: { targetPct: null, status: 'NONE', gapPct: null },
            },
            data: [],
          },
        });
      if (url === '/analytics/vehicle-share')
        return Promise.resolve({
          data: {
            period: {},
            groupBy: 'none',
            data: [],
            total: {
              key: null,
              label: null,
              total: 30,
              sources: [
                {
                  key: 'BROKER',
                  count: 20,
                  pct: 66.7,
                  drill: drill('placements', { source: 'BROKER' }),
                },
                { key: 'OWN', count: 10, pct: 33.3, drill: drill('placements', { source: 'OWN' }) },
              ],
            },
          },
        });
      return Promise.resolve({ data: { by: 'reason', kind: 'ENQUIRY_LOST', total: 0, data: [] } });
    });
  });

  it('renders both funnels, vehicle share in fixed source labels, empty lost-business state and freshness', async () => {
    mount('/reports/funnels');
    expect(await screen.findByTestId('funnel-enquiry')).toBeInTheDocument();
    expect(screen.getByTestId('funnel-placement')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bar:Broker' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bar:Own fleet' })).toBeInTheDocument();
    expect((await screen.findAllByText('No lost business in this period.')).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId('data-as-of')).toHaveTextContent('Data as of');
    expect(screen.getByText(/no target set/)).toBeInTheDocument();
  });

  it('group-by is sent to the funnel endpoints and kept in the URL', async () => {
    mount('/reports/funnels?groupBy=branch&period=last30');
    await screen.findByTestId('funnel-enquiry');
    expect(get).toHaveBeenCalledWith('/analytics/funnel/enquiries', {
      params: { period: 'last30', groupBy: 'branch' },
    });
  });
});

describe('task rows name the task and the record', () => {
  it('escalations to me show the task type and number, not just the branch', () => {
    render(
      <MemoryRouter>
        <EscalationsToMe
          rows={[
            {
              id: 'x1',
              level: 2,
              taskType: 'QUOTE_COLLECTION',
              number: 'ENQ-12',
              branch: 'Mumbai',
            },
            {
              id: 'x2',
              level: 1,
              taskType: 'EMAIL_REPLY',
              number: null,
              entity: 'EMAIL',
              branch: 'Pune',
            },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Collect quotes · ENQ-12')).toBeInTheDocument();
    expect(screen.getByText('Reply to email · Email')).toBeInTheDocument();
  });

  it('needs-attention chips do not repeat the branch name', () => {
    render(
      <MemoryRouter>
        <RedItems
          items={[
            {
              id: 'overdue_tasks',
              count: 2,
              oldestAt: null,
              drill: { path: '/tasks', params: {} },
              items: [
                {
                  id: 'a',
                  number: null,
                  branch: 'Mumbai',
                  owner: 'A',
                  since: null,
                  taskType: 'GENERAL',
                  entity: null,
                },
                {
                  id: 'b',
                  number: 'ENQ-3',
                  branch: 'Mumbai',
                  owner: 'A',
                  since: null,
                  taskType: 'RATE_TO_CLIENT',
                  entity: 'ENQUIRY',
                },
              ],
            },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('General task · Mumbai')).toBeInTheDocument();
    expect(screen.getByText('Send rate to client · ENQ-3 · Mumbai')).toBeInTheDocument();
  });
});
