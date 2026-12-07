import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/features/dashboards/charts/lazy', () => ({
  HBarChart: ({ labels }: { labels: string[] }) => (
    <div data-testid="sla-chart">{labels.join(',')}</div>
  ),
}));
vi.mock('@/features/supply/ui', () => ({
  BranchSelect: () => <div data-testid="branch-select" />,
}));

import { filtersFromUrl } from './SlaReportPage';
import SlaReportPage from './SlaReportPage';

const report = (over: Record<string, unknown> = {}) => ({
  period: { from: '2026-11-01T00:00:00Z', to: '2026-12-01T00:00:00Z' },
  scope: 'SCOPE',
  totals: { count: 5, branches: 2 },
  data: [
    {
      branchId: 'b1',
      branchName: 'Mumbai',
      zoneId: 'z',
      level: 1,
      count: 3,
      avgDelayMin: 45,
      pausedMin: 5,
    },
    {
      branchId: 'b1',
      branchName: 'Mumbai',
      zoneId: 'z',
      level: 2,
      count: 1,
      avgDelayMin: 190,
      pausedMin: 0,
    },
    {
      branchId: 'b2',
      branchName: 'Pune',
      zoneId: 'z',
      level: 1,
      count: 1,
      avgDelayMin: 20,
      pausedMin: 0,
    },
  ],
  items: [
    {
      escalationId: 'e1',
      level: 2,
      reason: 'ACK_OVERDUE',
      firedAt: '2026-11-20T05:00:00Z',
      taskId: 't1',
      taskType: 'BRANCH_ACK',
      branchId: 'b1',
      enquiryId: null,
      placementId: null,
      delayMin: 190,
    },
  ],
  ...over,
});

const route = (r: unknown) =>
  get.mockImplementation((url: string) =>
    url === '/zones'
      ? Promise.resolve({ data: { data: [] } })
      : r instanceof Error
        ? Promise.reject(r)
        : Promise.resolve({ data: r }),
  );

describe('SlaReportPage', () => {
  beforeEach(() => get.mockReset());

  it('shows the KPI row, the chart and both tables', async () => {
    route(report());
    renderScreen(<SlaReportPage />);
    expect(await screen.findByTestId('sla-tile-count')).toHaveTextContent('5');
    expect(screen.getByTestId('sla-tile-worst')).toHaveTextContent('190 min');
    expect(screen.getByTestId('sla-tile-top')).toHaveTextContent('Level 2');
    expect(screen.getByTestId('sla-chart')).toHaveTextContent('Mumbai,Pune');
    expect(screen.getAllByText('Mumbai').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Acknowledge requirement' })).toHaveAttribute(
      'href',
      '/tasks/t1',
    );
    expect(screen.getByRole('button', { name: /Export/ })).toBeEnabled();
  });

  it('says so when only own tasks are shown', async () => {
    route(report({ scope: 'OWN' }));
    renderScreen(<SlaReportPage />);
    expect(await screen.findByText(/only the tasks assigned to you/)).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    route(report({ totals: { count: 0, branches: 0 }, data: [], items: [] }));
    renderScreen(<SlaReportPage />);
    expect(await screen.findByText('No breaches in this period')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    route(new Error('boom'));
    renderScreen(<SlaReportPage />);
    const retry = await screen.findByRole('button', { name: /Try again/i });
    route(report());
    await userEvent.click(retry);
    await waitFor(() => expect(screen.getByTestId('sla-tile-count')).toBeInTheDocument());
  });

  it('turns the URL into the API filters (IST days, exclusive end)', () => {
    const f = filtersFromUrl({ from: '2026-11-01', to: '2026-11-30', level: '3', zoneId: 'z1' });
    expect(f.level).toBe(3);
    expect(f.zoneId).toBe('z1');
    expect(new Date(f.to).getTime() - new Date(f.from).getTime()).toBeGreaterThanOrEqual(
      29 * 86_400_000,
    );
    expect(filtersFromUrl({ level: '9' }).level).toBeUndefined();
  });
});
