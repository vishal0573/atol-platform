import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/features/dashboards/charts/lazy', () => ({
  HBarChart: () => <div data-testid="hbar" />,
  TrendLine: () => null,
}));
vi.mock('@/features/supply/ui', () => ({ BranchSelect: () => <div /> }));

import CommCostPage from './CommCostPage';

const report = {
  from: '2026-11',
  to: '2026-12',
  gstPercent: 18,
  totals: {
    messages: 300,
    billable: 200,
    costPaise: 12_500_000,
    gstPaise: 2_250_000,
    totalWithGstPaise: 14_750_000,
  },
  byMonth: [
    {
      month: '2026-11',
      messages: 100,
      billable: 80,
      costPaise: 5_000_000,
      gstPaise: 900_000,
      totalWithGstPaise: 5_900_000,
    },
    {
      month: '2026-12',
      messages: 200,
      billable: 120,
      costPaise: 7_500_000,
      gstPaise: 1_350_000,
      totalWithGstPaise: 8_850_000,
    },
  ],
  rows: [
    {
      month: '2026-11',
      branchId: 'b1',
      branchName: 'Pune',
      channel: 'WHATSAPP',
      messages: 60,
      billable: 50,
      costPaise: 3_000_000,
    },
    {
      month: '2026-12',
      branchId: 'b1',
      branchName: 'Pune',
      channel: 'WHATSAPP',
      messages: 90,
      billable: 60,
      costPaise: 4_000_000,
    },
    {
      month: '2026-12',
      branchId: 'b1',
      branchName: 'Pune',
      channel: 'SMS',
      messages: 40,
      billable: 40,
      costPaise: 500_000,
    },
    {
      month: '2026-12',
      branchId: 'b2',
      branchName: 'Delhi',
      channel: 'EMAIL',
      messages: 10,
      billable: 0,
      costPaise: 0,
    },
  ],
};

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ data: report });
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['comms.cost'], fieldGroups: [] },
    status: 'authenticated',
  });
});

function mount(url: string) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <CommCostPage />
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

describe('communication cost', () => {
  it('asks the API for the chosen months and shows totals with GST separate', async () => {
    mount('/communication/cost?from=2026-11&to=2026-12');
    expect(await screen.findByTestId('cost-cost')).toHaveTextContent('₹1,25,000.00');
    expect(screen.getByTestId('cost-gst')).toHaveTextContent('₹22,500.00 (18%)');
    expect(screen.getByTestId('cost-total')).toHaveTextContent('₹1,47,500.00');
    expect(get).toHaveBeenCalledWith('/analytics/communication-cost', {
      params: { from: '2026-11', to: '2026-12', branchId: undefined },
    });
  });

  it('table view lists cost per branch and channel, summed over the months', async () => {
    mount('/communication/cost?from=2026-11&to=2026-12');
    await screen.findByTestId('cost-chart');
    fireEvent.click(screen.getByText('Table'));
    const table = await screen.findAllByRole('row');
    const text = table.map((r) => r.textContent ?? '').join('|');
    expect(text).toContain('Pune');
    expect(text).toContain('WhatsApp');
    expect(text).toContain('₹70,000.00'); // WhatsApp Pune: 30,000 + 40,000
    expect(within(screen.getByTestId('cost-months')).getByText('Nov 2026')).toBeInTheDocument();
  });

  it('says the budget is company-wide when the figures cover only some branches (D-99)', async () => {
    get.mockResolvedValue({
      data: { ...report, budget: { budgetPaise: 5_000_000, wholeCompany: false, overBudget: [] } },
    });
    mount('/communication/cost?from=2026-11&to=2026-12');
    expect(await screen.findByTestId('cost-budget-company-only')).toHaveTextContent(
      'for the whole company',
    );
    expect(screen.queryByTestId('cost-over-budget')).toBeNull();
  });

  it('no company-wide note when the view is the whole company', async () => {
    get.mockResolvedValue({
      data: { ...report, budget: { budgetPaise: 5_000_000, wholeCompany: true, overBudget: [] } },
    });
    mount('/communication/cost?from=2026-11&to=2026-12');
    await screen.findByTestId('cost-chart');
    expect(screen.queryByTestId('cost-budget-company-only')).toBeNull();
  });

  it('shows an empty state when nothing was sent', async () => {
    get.mockResolvedValue({ data: { ...report, rows: [], byMonth: [] } });
    mount('/communication/cost');
    expect(await screen.findByText('No messages in these months.')).toBeInTheDocument();
  });
});
