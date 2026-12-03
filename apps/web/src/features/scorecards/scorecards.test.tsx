import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: vi.fn() },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('@/features/dashboards/charts/lazy', () => ({
  HBarChart: ({ labels }: { labels: string[] }) => <div data-testid="hbar">{labels.join('|')}</div>,
  TrendLine: () => <div data-testid="trend" />,
}));

import LeaguePage from './LeaguePage';
import ScorecardPage from './ScorecardPage';

const league = (rows: object[]) => ({
  level: 'branch',
  period: { type: 'MONTH', start: '2026-12-01', end: '2026-12-31' },
  asOf: new Date().toISOString(),
  source: 'SNAPSHOT',
  data: rows,
});
const row = (o: object) => ({
  rank: null,
  id: 'x',
  name: 'X',
  score: null,
  sampleSize: 0,
  noActivity: false,
  trend: 'none',
  previousScore: null,
  drill: {},
  ...o,
});
const LEAGUE = league([
  row({
    rank: 1,
    id: 'b1',
    name: 'Mumbai',
    score: 82.5,
    sampleSize: 120,
    trend: 'up',
    previousScore: 70,
    drill: { scorecard: { subjectType: 'BRANCH', subjectId: 'b1' } },
  }),
  row({
    rank: 1,
    id: 'b2',
    name: 'Pune',
    score: 82.5,
    sampleSize: 90,
    trend: 'down',
    previousScore: 90,
    drill: { scorecard: { subjectType: 'BRANCH', subjectId: 'b2' } },
  }),
  row({
    rank: 3,
    id: 'b3',
    name: 'Nagpur',
    score: 60,
    sampleSize: 30,
    trend: 'flat',
    previousScore: 60,
    drill: { scorecard: { subjectType: 'BRANCH', subjectId: 'b3' } },
  }),
  row({
    rank: null,
    id: 'b4',
    name: 'Indore',
    score: null,
    noActivity: true,
    drill: { scorecard: { subjectType: 'BRANCH', subjectId: 'b4' } },
  }),
]);

const detail = (o: object = {}) => ({
  subjectType: 'BRANCH',
  subjectId: 'b1',
  name: 'Mumbai',
  code: 'MUM',
  branchId: null,
  status: null,
  score: 82.5,
  rank: 1,
  sampleSize: 120,
  noActivity: false,
  lowVolume: false,
  metrics: {
    values: {
      ackOnTime: 90,
      slaCompliance: 80,
      quoteCollection: null,
      placementSuccess: 75,
      rateSentInTime: 70,
      clientRating: null,
    },
    effectiveWeights: {
      ackOnTime: 29,
      slaCompliance: 29,
      placementSuccess: 24,
      rateSentInTime: 18,
    },
    tasks: {
      handled: 50,
      ackEligible: 40,
      ackOnTime: 36,
      breaches: 10,
      medianAckSec: 300,
      escalations: 1,
      pausedSec: 0,
    },
    requirements: { total: 0, quoted3Plus: 0 },
    placements: { placed: 30, partial: 5, failed: 5 },
    enquiries: { received: 70, withFirstQuote: 50, rateSentInTime: 35 },
    rating: { n: 0, avg: null },
  },
  period: { type: 'MONTH', start: '2026-12-01', end: '2026-12-31' },
  asOf: new Date().toISOString(),
  source: 'SNAPSHOT',
  trend: [
    { periodStart: '2026-12-01', score: 82.5, rank: 1, sampleSize: 120 },
    { periodStart: '2026-11-01', score: 70, rank: 2, sampleSize: 100 },
  ],
  footnote: { pausedSecExcluded: 1800 },
  ...o,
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
            <Route path="/reports/scorecards" element={<LeaguePage />} />
            <Route path="/reports/scorecards/:subjectType/:subjectId" element={<ScorecardPage />} />
            <Route path="/reports/drill" element={<Where />} />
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
  asUser(['scores.league', 'scores.view', 'vendors.view']);
  get.mockImplementation((url: string) => {
    if (url === '/scorecards/league') return Promise.resolve({ data: LEAGUE });
    if (url.startsWith('/scorecards/BRANCH/')) return Promise.resolve({ data: detail() });
    if (url === '/scorecards/inactive-brokers')
      return Promise.resolve({
        data: {
          data: [],
          meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 },
          thresholdDays: 180,
        },
      });
    return Promise.resolve({ data: { data: [] } });
  });
});

describe('league table', () => {
  it('shows ranks with a shared rank for a tie, trend in words, and never ranks a branch with no activity', async () => {
    mount('/reports/scorecards');
    await screen.findByText('Mumbai');
    const ranks = screen.getAllByText(/^#\d$/).map((e) => e.textContent);
    expect(ranks).toEqual(['#1', '#1', '#3']);
    expect(screen.getAllByTestId('trend-up')[0]).toHaveTextContent('Up');
    expect(screen.getAllByTestId('trend-up')[0]).toHaveTextContent('was 70.0');
    expect(screen.getByTestId('trend-down')).toHaveTextContent('Down');
    const idle = screen.getByTestId('no-activity');
    expect(idle).toHaveTextContent('No activity');
    expect(screen.getAllByText('Not ranked').length).toBeGreaterThan(0);
    // the no-activity branch stays out of the chart
    fireEvent.click(screen.getByText('Chart'));
    expect(await screen.findByTestId('hbar')).toHaveTextContent('Mumbai|Pune|Nagpur');
    expect(screen.getByTestId('hbar')).not.toHaveTextContent('Indore');
  });

  it('opens the branch scorecard from a row', async () => {
    mount('/reports/scorecards');
    fireEvent.click(await screen.findByText('Mumbai'));
    expect(await screen.findByTestId('scorecard')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/reports/scorecards/branch/b1');
  });

  it('shows the formula under the league and offers only the views the user may see', async () => {
    asUser(['scores.view']);
    get.mockImplementation(() =>
      Promise.resolve({
        data: {
          data: [],
          period: { type: 'MONTH', start: '2026-12-01', end: '2026-12-31' },
          asOf: null,
          source: 'LIVE',
          meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 },
        },
      }),
    );
    mount('/reports/scorecards');
    expect(await screen.findByText(/No broker scores/)).toBeInTheDocument();
    expect(screen.queryByText('Branches')).toBeNull();
    expect(get).not.toHaveBeenCalledWith('/scorecards/league', expect.anything());
  });

  it('lists inactive brokers with the rule that put them there', async () => {
    mount('/reports/scorecards?view=inactive');
    await waitFor(() =>
      expect(screen.getByTestId('inactive-threshold')).toHaveTextContent('after 180 days'),
    );
    expect(await screen.findByText(/No inactive brokers/)).toBeInTheDocument();
  });
});

describe('scorecard', () => {
  it('shows score, counts beside percentages, the weights used and the formula footnote', async () => {
    mount('/reports/scorecards/branch/b1');
    expect(await screen.findByTestId('score-hero')).toHaveTextContent('82.5');
    const ack = screen.getByTestId('measure-ackOnTime');
    expect(ack).toHaveTextContent('36 of 40');
    expect(ack).toHaveTextContent('counts for 29% of the score');
    expect(screen.getByTestId('measure-quoteCollection')).toHaveTextContent('left out');
    const note = screen.getByTestId('formula-footnote');
    expect(note).toHaveTextContent(/weighted average of the measures that have data/);
    expect(note).toHaveTextContent('Acknowledged on time 29%');
    expect(note).toHaveTextContent('30 minutes of paused time');
  });

  it('shows "No activity" with no score or rank instead of a zero', async () => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: detail({
          score: null,
          rank: null,
          noActivity: true,
          sampleSize: 0,
          metrics: { values: {}, effectiveWeights: {}, noActivity: true },
        }),
      }),
    );
    mount('/reports/scorecards/branch/b1');
    const card = await screen.findByTestId('scorecard');
    expect(within(card).getByTestId('no-activity')).toBeInTheDocument();
    expect(within(card).queryByTestId('score-hero')).toBeNull();
    expect(within(card).getByText('Not ranked')).toBeInTheDocument();
  });

  it('flags a low sample in words', async () => {
    get.mockImplementation(() =>
      Promise.resolve({ data: detail({ lowVolume: true, sampleSize: 3 }) }),
    );
    mount('/reports/scorecards/branch/b1');
    expect(await screen.findByTestId('low-sample')).toHaveTextContent('Few tasks');
    expect(screen.getByText(/Based on few tasks/)).toBeInTheDocument();
  });
});
