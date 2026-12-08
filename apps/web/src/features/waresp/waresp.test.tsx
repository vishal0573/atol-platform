import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

function renderAt(ui: ReactElement, entry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AntdApp>{ui}</AntdApp>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/features/supply/ui', () => ({
  BranchSelect: () => <div data-testid="branch-select" />,
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => true }));

import WaResponsePage, { filtersFromUrl } from './WaResponsePage';

const row = (over: Record<string, unknown> = {}) => ({
  conversations: 10,
  replied: 8,
  withinTimer: 6,
  unanswered: 2,
  medianFirstReplyMin: 12.5,
  pctWithinTimer: 60,
  ...over,
});
const report = (over: Record<string, unknown> = {}) => ({
  period: { from: '2026-11-01', to: '2026-11-30' },
  totals: row(),
  byPerson: [
    { personId: 'p1', name: 'Asha Rao', ...row() },
    {
      personId: null,
      name: null,
      ...row({ conversations: 1, unanswered: 0, pctWithinTimer: null }),
    },
  ],
  byBranch: [{ branchId: 'b1', name: 'Mumbai', ...row() }],
  ...over,
});
const conversations = {
  data: [
    {
      id: 'c1',
      vendorFirm: 'Sharma Transport',
      contactName: null,
      contactPhoneMasked: '98xxxxxx11',
      status: 'REPLIED',
      branch: { id: 'b1', name: 'Mumbai' },
      assignedTo: { id: 'p1', name: 'Asha Rao' },
      startedAt: '2026-11-20T05:00:00Z',
      firstResponseDueAt: '2026-11-20T05:15:00Z',
      firstRespondedAt: '2026-11-20T05:40:00Z',
      replyMin: 40,
      outcome: 'LATE',
    },
  ],
  meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
};

const route = (r: unknown) =>
  get.mockImplementation((url?: string) => {
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve({ data: String(url).endsWith('/conversations') ? conversations : r });
  });

describe('WaResponsePage', () => {
  beforeEach(() => get.mockReset());

  it('shows the KPI row and both tables', async () => {
    route(report());
    renderAt(<WaResponsePage />);
    expect(await screen.findByTestId('waresp-tile-conversations')).toHaveTextContent('10');
    expect(screen.getByTestId('waresp-tile-median')).toHaveTextContent('12.5 min');
    expect(screen.getByTestId('waresp-tile-within')).toHaveTextContent('60%');
    expect(screen.getByTestId('waresp-tile-unanswered')).toHaveTextContent('2');
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getAllByText('Not assigned').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mumbai').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Export/ })).toBeEnabled();
  });

  it('opens the conversations behind a number, linked to the inbox', async () => {
    route(report());
    renderAt(<WaResponsePage />, '/?metric=unanswered&person=p1');
    const drill = await screen.findByTestId('waresp-drill');
    const link = await within(drill).findByRole('link', { name: 'Sharma Transport' });
    expect(link).toHaveAttribute('href', '/whatsapp/c1');
    expect(within(drill).getByText('Replied late')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      '/reports/wa-response/conversations',
      expect.objectContaining({
        params: expect.objectContaining({ metric: 'unanswered', person: 'p1' }),
      }),
    );
  });

  it('a number in the table opens the list', async () => {
    route(report());
    renderAt(<WaResponsePage />);
    await screen.findByTestId('waresp-tile-conversations');
    await userEvent.click(
      screen.getAllByRole('button', { name: /Show the conversations for 2/ })[0]!,
    );
    expect(await screen.findByTestId('waresp-drill')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    route(report({ totals: row({ conversations: 0 }) }));
    renderAt(<WaResponsePage />);
    expect(await screen.findByText('No conversations in this period')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    route(new Error('boom'));
    renderAt(<WaResponsePage />);
    const retry = await screen.findByRole('button', { name: /Try again/i });
    route(report());
    await userEvent.click(retry);
    await waitFor(() =>
      expect(screen.getByTestId('waresp-tile-conversations')).toBeInTheDocument(),
    );
  });

  it('turns the URL into the filters', () => {
    const f = filtersFromUrl({
      from: '2026-11-01',
      to: '2026-11-30',
      branchId: 'b1',
      metric: 'late',
      person: 'none',
    });
    expect(f).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
      branchId: 'b1',
      metric: 'late',
      person: 'none',
    });
    expect(filtersFromUrl({ metric: 'bogus', person: 'x' })).toMatchObject({
      metric: undefined,
      person: undefined,
    });
  });
});
