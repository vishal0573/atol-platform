import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { setLanguage } from '@/i18n';
import { RequireAuth } from '@/app/guards';
import { useAuthStore } from '@/stores/authStore';

import type * as PublicApiModule_ from './publicApi';
type PublicApiModule = typeof PublicApiModule_;

const get = vi.fn();
const post = vi.fn();
vi.mock('./publicApi', async (orig) => {
  const real = await orig<PublicApiModule>();
  return {
    ...real,
    publicApi: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  };
});
// The staff client must never be touched by the public pages.
const staffGet = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => staffGet(...a), post: (...a: unknown[]) => staffGet(...a) },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import FeedbackPublicPage from './FeedbackPublicPage';
import { PublicLayout } from './PublicLayout';
import QuotePage from './QuotePage';
import { publicRoutes } from './routes';

// jsdom cannot run lazy data-router routes (AbortSignal mismatch), so the tests mount the same tree eagerly.
const eagerPublicRoutes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/q/:token', element: <QuotePage /> },
      { path: '/feedback/:token', element: <FeedbackPublicPage /> },
    ],
  },
];

const problem = (
  status: number,
  code: string,
  extra: Partial<ConstructorParameters<typeof AppError>[0]> = {},
) => new AppError({ status, code, ...extra });

const summary = {
  number: 'PL-1042',
  origin: 'Mumbai',
  destination: 'Pune',
  vehicleType: '32 ft MXL',
  qty: 3,
  deadlineAt: '2026-12-10T10:00:00.000Z',
  expiresAt: '2026-12-10T10:00:00.000Z',
  language: 'en',
};

function renderRoutes(path: string, routes: RouteObject[] = eagerPublicRoutes) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <RouterProvider router={router} />
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  vi.clearAllMocks();
  await setLanguage('en');
  useAuthStore.setState({ me: null, status: 'anonymous' } as never);
});

describe('public routes', () => {
  it('are registered at the router root, outside the authenticated layout', () => {
    const paths = publicRoutes[0]!.children!.map((c) => c.path);
    expect(paths).toEqual(['/q/:token', '/privacy', '/account-deletion', '/feedback/:token']);
    expect(publicRoutes[0]!.path).toBeUndefined();
  });

  it('open without login and are not bounced to /login', async () => {
    get.mockResolvedValue({ data: summary });
    const routes: RouteObject[] = [
      ...eagerPublicRoutes,
      { path: '/', element: <RequireAuth>app</RequireAuth> },
      { path: '/login', element: <div>login page</div> },
    ];
    renderRoutes('/q/abcdefghijklmnopqrstu', routes);
    expect(await screen.findByText('Send your rate')).toBeInTheDocument();
    expect(screen.queryByText('login page')).toBeNull();
    expect(staffGet).not.toHaveBeenCalled();
    expect(get.mock.calls[0]![0]).toBe('/public/quote-links/abcdefghijklmnopqrstu');
  });

  it('also open for a signed-in user', async () => {
    useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
    get.mockResolvedValue({
      data: { placementNumber: 'PL-9', route: 'A - B', client: 'Acme', expiresAt: 'x' },
    });
    renderRoutes('/feedback/abcdefghijklmnopqrstu');
    expect(await screen.findByText('How was our service?')).toBeInTheDocument();
  });

  it('shows the language switch and defaults to Hindi for a Hindi browser', async () => {
    localStorage.clear(); // no stored choice yet
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['hi-IN']);
    get.mockResolvedValue({ data: { ...summary, language: 'en' } });
    renderRoutes('/q/abcdefghijklmnopqrstu');
    expect(await screen.findByText('अपना रेट भेजें')).toBeInTheDocument();
    expect(screen.getByText('EN')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('quote page', () => {
  const open = () => renderRoutes('/q/abcdefghijklmnopqrstu');

  it('shows the requirement summary from the API', async () => {
    get.mockResolvedValue({ data: summary });
    open();
    expect(await screen.findByText('PL-1042')).toBeInTheDocument();
    expect(screen.getByText('Mumbai - Pune')).toBeInTheDocument();
    expect(screen.getByText('32 ft MXL')).toBeInTheDocument();
  });

  it.each([
    [404, 'NOT_FOUND', 'This link is not valid'],
    [410, 'LINK_EXPIRED', 'This link has expired'],
    [410, 'LINK_USED', 'This link was already used'],
  ])('shows a clear state for %s %s', async (status, code, title) => {
    get.mockRejectedValue(problem(status, code));
    open();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('shows a retry for a network error and loads on retry', async () => {
    get.mockRejectedValueOnce(problem(0, 'NETWORK_ERROR', { retryable: true }));
    get.mockResolvedValueOnce({ data: summary });
    open();
    expect(await screen.findByText('No connection')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('PL-1042')).toBeInTheDocument();
  });

  async function toRateStep() {
    get.mockResolvedValue({ data: summary });
    open();
    await userEvent.click(await screen.findByRole('button', { name: /Send my rate/ }));
  }

  it('validates the rate, shows per-vehicle and total in Indian format, then sends once with an idempotency key', async () => {
    await toRateStep();
    await userEvent.click(screen.getByRole('button', { name: /Send my rate/ }));
    expect(await screen.findByText('Enter your rate.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Rate for 1 vehicle (₹)'), '42500');
    expect(screen.getByTestId('quote-total')).toHaveTextContent('₹42,500 for each vehicle');
    expect(screen.getByTestId('quote-total')).toHaveTextContent('Total for 3 vehicles: ₹1,27,500');

    let release: (v: unknown) => void = () => undefined;
    post.mockReturnValue(new Promise((r) => (release = r)));
    const send = screen.getByRole('button', { name: /Send my rate/ });
    await userEvent.dblClick(send);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    release({ data: { ok: true } });

    expect(await screen.findByText('Quote sent')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, cfg] = post.mock.calls[0]!;
    expect(url).toBe('/public/quote-links/abcdefghijklmnopqrstu/quotes');
    expect(body).toEqual({ ratePaise: 4_250_000, qtyAvailable: 3, availability: 'NOW' });
    expect((cfg as { headers: Record<string, string> }).headers['Idempotency-Key']).toMatch(
      /[0-9a-f-]{36}/,
    );
  });

  it('keeps the form and the same idempotency key after a network failure, then succeeds', async () => {
    await toRateStep();
    await userEvent.type(screen.getByLabelText('Rate for 1 vehicle (₹)'), '1000');
    post.mockRejectedValueOnce(problem(0, 'NETWORK_ERROR', { retryable: true }));
    post.mockResolvedValueOnce({ data: { ok: true } });
    await userEvent.click(screen.getByRole('button', { name: /Send my rate/ }));
    expect(await screen.findByTestId('public-not-sent')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Send my rate/ }));
    expect(await screen.findByText('Quote sent')).toBeInTheDocument();
    const k = (i: number) =>
      (post.mock.calls[i]![2] as { headers: Record<string, string> }).headers['Idempotency-Key'];
    expect(k(0)).toBe(k(1));
  });

  it('turns into the closed state when the requirement closed meanwhile', async () => {
    await toRateStep();
    await userEvent.type(screen.getByLabelText('Rate for 1 vehicle (₹)'), '1000');
    post.mockRejectedValue(problem(422, 'REQUIREMENT_CLOSED'));
    await userEvent.click(screen.getByRole('button', { name: /Send my rate/ }));
    expect(await screen.findByText('This requirement is closed')).toBeInTheDocument();
  });

  it('declines with a reason', async () => {
    get.mockResolvedValue({ data: summary });
    open();
    await userEvent.click(await screen.findByRole('button', { name: /I cannot supply/ }));
    await userEvent.type(screen.getByLabelText('Reason (optional)'), 'No vehicle free');
    post.mockResolvedValue({ data: { ok: true } });
    await userEvent.click(screen.getByRole('button', { name: /Yes, I cannot supply/ }));
    expect(await screen.findByText('Reply sent')).toBeInTheDocument();
    expect(post.mock.calls[0]![0]).toBe('/public/quote-links/abcdefghijklmnopqrstu/decline');
    expect(post.mock.calls[0]![1]).toEqual({ reason: 'No vehicle free' });
  });
});

describe('feedback page', () => {
  const info = { placementNumber: 'PL-9', route: 'Mumbai - Pune', client: 'Acme', expiresAt: 'x' };
  const open = () => renderRoutes('/feedback/abcdefghijklmnopqrstu');

  it('requires a rating, sends rating and comment once, then says thank you', async () => {
    get.mockResolvedValue({ data: info });
    open();
    expect(await screen.findByText('PL-9')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Send feedback/ }));
    expect(await screen.findByText('Please choose 1 to 5 stars.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('radio', { name: /4 out of 5/ }));
    expect(screen.getByTestId('rating-label')).toHaveTextContent('Good');
    await userEvent.type(screen.getByLabelText(/Anything to add/), 'On time');
    post.mockResolvedValue({ data: { received: true } });
    await userEvent.dblClick(screen.getByRole('button', { name: /Send feedback/ }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]![0]).toBe('/public/feedback/abcdefghijklmnopqrstu');
    expect(post.mock.calls[0]![1]).toEqual({ rating: 4, comment: 'On time' });
  });

  it('shows the expired state', async () => {
    get.mockRejectedValue(problem(410, 'LINK_EXPIRED'));
    open();
    expect(await screen.findByText('This link has expired')).toBeInTheDocument();
  });

  it('shows the already-used state when the link was used before submitting', async () => {
    get.mockResolvedValue({ data: info });
    open();
    await userEvent.click(await screen.findByRole('radio', { name: /5 out of 5/ }));
    post.mockRejectedValue(problem(410, 'LINK_USED'));
    await userEvent.click(screen.getByRole('button', { name: /Send feedback/ }));
    expect(await screen.findByText('This link was already used')).toBeInTheDocument();
  });
});

describe('public client', () => {
  it('is a separate axios instance without the auth or refresh interceptors', async () => {
    const real = await vi.importActual<PublicApiModule>('./publicApi');
    expect(real.publicApi.defaults.withCredentials).toBe(false);
    expect(real.classifyLinkError(problem(404, 'NOT_FOUND'))).toBe('invalid');
    expect(real.classifyLinkError(problem(0, 'NETWORK_ERROR'))).toBe('network');
    expect(real.classifyLinkError(problem(410, 'LINK_USED'))).toBe('used');
  });
});
