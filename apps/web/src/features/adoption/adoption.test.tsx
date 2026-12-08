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
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => true }));

import AdoptionPage, { filtersFromUrl } from './AdoptionPage';

const counts = { brokers: 10, withApp: 6, active30: 4, phoneOnly: 6, noApp: 4, inactive30: 2 };
const report = (over: Record<string, unknown> = {}) => ({
  activeDays: 30,
  totals: counts,
  byBranch: [
    { branchId: 'b1', name: 'Mumbai', ...counts },
    {
      branchId: 'b2',
      name: 'Pune',
      ...counts,
      brokers: 3,
      phoneOnly: 0,
      active30: 3,
      withApp: 3,
      noApp: 0,
      inactive30: 0,
    },
  ],
  ...over,
});
const phoneOnly = {
  data: [
    {
      vendorId: 'v1',
      firm: 'Kumar Roadlines',
      code: 'V-100',
      type: 'BROKER',
      branch: { id: 'b1', name: 'Mumbai' },
      state: 'INACTIVE_30D',
      lastAppActiveAt: '2026-10-01T05:00:00Z',
      phoneQuotes: 4,
      lastPhoneQuoteAt: null,
      contactName: 'Kumar',
      phone: '98xxxxxx11',
      phoneMasked: true,
    },
  ],
  meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
};
const route = (r: unknown) =>
  get.mockImplementation((url?: string) => {
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve({ data: String(url).includes('phone-only') ? phoneOnly : r });
  });

describe('AdoptionPage', () => {
  beforeEach(() => get.mockReset());

  it('shows brokers, with app, active and phone-only by branch', async () => {
    route(report());
    renderAt(<AdoptionPage />);
    expect(await screen.findByTestId('adoption-tile-brokers')).toHaveTextContent('10');
    expect(screen.getByTestId('adoption-tile-with-app')).toHaveTextContent('6');
    expect(screen.getByTestId('adoption-tile-active')).toHaveTextContent('4');
    expect(screen.getByTestId('adoption-tile-phone-only')).toHaveTextContent('6');
    expect(screen.getByText('Mumbai')).toBeInTheDocument();
    expect(screen.getByText('Pune')).toBeInTheDocument();
  });

  it('tapping phone-only opens the list that can be exported', async () => {
    route(report());
    renderAt(<AdoptionPage />);
    await screen.findByTestId('adoption-tile-brokers');
    await userEvent.click(screen.getByRole('button', { name: /Show the phone-only brokers: 6/ }));
    const list = await screen.findByTestId('adoption-list');
    expect(await within(list).findByText('Kumar Roadlines (V-100)')).toBeInTheDocument();
    expect(within(list).getByText('App not used in 30 days')).toBeInTheDocument();
    expect(within(list).getByText(/partly hidden/)).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: /Export/ })).toBeEnabled();
  });

  it('shows the empty state', async () => {
    route(report({ totals: { ...counts, brokers: 0 }, byBranch: [] }));
    renderAt(<AdoptionPage />);
    expect(await screen.findByText('No brokers to count')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    route(new Error('boom'));
    renderAt(<AdoptionPage />);
    const retry = await screen.findByRole('button', { name: /Try again/i });
    route(report());
    await userEvent.click(retry);
    await waitFor(() => expect(screen.getByTestId('adoption-tile-brokers')).toBeInTheDocument());
  });

  it('reads the list selection from the URL', () => {
    expect(
      filtersFromUrl({ list: 'phone-only', branch: 'b1', state: 'NO_APP', page: '2' }),
    ).toMatchObject({
      list: true,
      branch: 'b1',
      state: 'NO_APP',
      page: 2,
    });
    expect(filtersFromUrl({ state: 'bogus' }).state).toBeUndefined();
  });
});
