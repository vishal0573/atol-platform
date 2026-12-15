import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirePermission } from '@/app/guards';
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
vi.mock('@/features/supply/ui', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  RouteSelect: ({ ariaLabel }: { ariaLabel?: string }) => <input aria-label={ariaLabel} />,
  VehicleTypeSelect: ({ ariaLabel }: { ariaLabel?: string }) => <input aria-label={ariaLabel} />,
}));

import FinderPage from './FinderPage';

const vendor = (rank: number, o: object = {}) => ({
  rank,
  vendorId: `v${rank}`,
  firm: `Firm ${rank}`,
  code: `V${rank}`,
  type: 'BROKER',
  status: 'ACTIVE',
  baseCity: 'Pune',
  appUser: false,
  score: 4,
  trips: 10 - rank,
  sampleSize: 10,
  lowSample: false,
  lastTripAt: '2026-11-20T10:00:00Z',
  quotes: 5,
  wins: 2,
  winRatePct: 40,
  blacklisted: false,
  nearby: false,
  viaRoute: null,
  lowestPaise: 1_500_000 + rank * 100_000,
  averagePaise: 1_700_000 + rank * 100_000,
  lastPaise: 1_650_000,
  contact: { phoneAvailable: true, whatsapp: { available: true, reason: null } },
  ...o,
});
const resp = (rows: object[], o: object = {}) => ({
  data: rows,
  meta: { page: 1, pageSize: 25, total: rows.length, totalPages: 1 },
  period: { months: 3, fromMonth: '2026-10-01', toMonth: '2026-12-01' },
  ratesVisible: true,
  contactVisible: true,
  empty: rows.length === 0,
  fallback: rows.length === 0 ? { type: 'MATCHING', routeId: 'r1', vehicleTypeId: 't1' } : null,
  nearbyRoutes: [],
  ...o,
});

function mount(
  url = '/reports/vendor-finder?routeId=r1&vehicleTypeId=t1',
  perms = ['finder.view', 'finder.contact', 'rates.view'],
) {
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: perms, fieldGroups: [] },
    status: 'authenticated',
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route
              path="/reports/vendor-finder"
              element={
                <RequirePermission perm={['finder.view']}>
                  <FinderPage />
                </RequirePermission>
              }
            />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  get.mockReset();
  post.mockReset();
  get.mockImplementation(() =>
    Promise.resolve({
      data: resp([vendor(1), vendor(2, { lowSample: true }), vendor(3, { blacklisted: true })]),
    }),
  );
});

describe('vendor finder', () => {
  it('has named From/To and vehicle pickers', async () => {
    mount('/reports/vendor-finder');
    expect(await screen.findByLabelText('From and to route')).toBeInTheDocument();
    expect(screen.getByLabelText('Vehicle type')).toBeInTheDocument();
    expect(screen.getByTestId('pick-both')).toBeInTheDocument();
    // only the option-list lookup may run before the user picks a route
    expect(get.mock.calls.filter((c) => c[0] !== '/lookups/options')).toHaveLength(0);
  });

  it('shows the ranked list: lowest, average, last rate, trips, last trip date, flags', async () => {
    mount();
    const first = await screen.findByText('Firm 1');
    expect(first).toBeInTheDocument();
    const names = screen.getAllByText(/^Firm \d$/).map((n) => n.textContent);
    expect(names).toEqual(['Firm 1', 'Firm 2', 'Firm 3']);
    expect(screen.getAllByText('₹16,000').length).toBeGreaterThan(0); // lowest of rank 1
    expect(screen.getAllByText('₹18,000').length).toBeGreaterThan(0); // average
    expect(screen.getAllByText('₹16,500').length).toBeGreaterThan(0); // last
    expect(screen.getByText('Cheapest')).toBeInTheDocument();
    expect(screen.getByText('few trips')).toBeInTheDocument();
    expect(screen.getByText('Blacklisted')).toBeInTheDocument();
    expect(screen.getAllByText('20-Nov-2026').length).toBeGreaterThan(0);
  });

  it('never has a phone number in the list; reveal POSTs the audited CALL contact, then offers a tel: link', async () => {
    post.mockResolvedValue({
      data: {
        vendorId: 'v1',
        channel: 'CALL',
        phone: '919811100001',
        whatsapp: null,
        blacklisted: false,
      },
    });
    mount();
    await screen.findByText('Firm 1');
    expect(screen.queryByText(/98111/)).toBeNull();
    const box = within(screen.getByTestId('contact-v1'));
    fireEvent.click(box.getByTestId('reveal-btn'));
    const link = await box.findByTestId('call-link');
    expect(link).toHaveAttribute('href', 'tel:+919811100001');
    expect(link).toHaveTextContent('98111 00001');
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]?.[0]).toBe('/analytics/vendor-finder/v1/contact');
    expect(post.mock.calls[0]?.[1]).toEqual({
      channel: 'CALL',
      routeId: 'r1',
      vehicleTypeId: 't1',
    });
    expect(post.mock.calls[0]?.[2]?.headers?.['Idempotency-Key']).toBeTruthy();
  });

  it('WhatsApp POSTs its own audited contact and opens the wa.me deep link with the returned number', async () => {
    post.mockResolvedValue({
      data: {
        vendorId: 'v1',
        channel: 'WHATSAPP',
        phone: null,
        whatsapp: '+91 98111 00002',
        blacklisted: false,
      },
    });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    mount();
    await screen.findByText('Firm 1');
    fireEvent.click(within(screen.getByTestId('contact-v1')).getByTestId('wa-btn'));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(post.mock.calls[0]?.[1]).toMatchObject({ channel: 'WHATSAPP' });
    expect(open.mock.calls[0]?.[0]).toBe('https://wa.me/919811100002');
  });

  it('blacklisted vendors cannot be messaged; opted-out vendors have WhatsApp disabled', async () => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: resp([
          vendor(1, { blacklisted: true }),
          vendor(2, {
            contact: { phoneAvailable: false, whatsapp: { available: false, reason: 'OPTED_OUT' } },
          }),
        ]),
      }),
    );
    mount();
    await screen.findByText('Firm 1');
    expect(within(screen.getByTestId('contact-v1')).getByTestId('wa-btn')).toBeDisabled();
    const two = within(screen.getByTestId('contact-v2'));
    expect(two.getByTestId('wa-btn')).toBeDisabled();
    expect(two.getByTestId('reveal-btn')).toBeDisabled();
  });

  it('without rates.view / finder.contact there are no rate or contact columns', async () => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: resp(
          [
            vendor(1, {
              lowestPaise: undefined,
              averagePaise: undefined,
              lastPaise: undefined,
              contact: undefined,
            }),
          ],
          {
            ratesVisible: false,
            contactVisible: false,
          },
        ),
      }),
    );
    mount('/reports/vendor-finder?routeId=r1&vehicleTypeId=t1', ['finder.view']);
    await screen.findByText('Firm 1');
    expect(screen.queryByText('Lowest')).toBeNull();
    expect(screen.queryByTestId('reveal-btn')).toBeNull();
    expect(screen.getByText('Rates are not shown for your role.')).toBeInTheDocument();
  });

  it('empty result offers the matching fallback', async () => {
    get.mockImplementation(() => Promise.resolve({ data: resp([]) }));
    mount();
    expect(
      await screen.findByText('No past vendor for this route and vehicle type.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('matching-link')).toHaveAttribute('href', '/brokers');
  });

  it('is gated by finder.view', async () => {
    mount('/reports/vendor-finder', ['rates.view']);
    expect(await screen.findByText(/do not have access/i)).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('sends rank, months and filters to the API', async () => {
    mount('/reports/vendor-finder?routeId=r1&vehicleTypeId=t1&rank=trips&months=6&nearby=1');
    await screen.findByText('Firm 1');
    expect(get).toHaveBeenCalledWith('/analytics/vendor-finder', {
      params: {
        routeId: 'r1',
        vehicleTypeId: 't1',
        months: 6,
        rank: 'trips',
        nearby: true,
        page: 1,
        pageSize: 25,
      },
    });
  });
});
