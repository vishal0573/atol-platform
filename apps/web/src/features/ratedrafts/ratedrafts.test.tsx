import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
const copy = vi.fn().mockResolvedValue(true);
vi.mock('@/lib/blob', () => ({ copyText: (t: string) => copy(t) }));

import { AppError } from '@/api/problem';
import { SendQuoteLinkButton } from '../quotelinks/SendQuoteLinkButton';
import RateDraftsPage from './RateDraftsPage';
import type { RateDraft } from './api';

const draft = (over: Partial<RateDraft> = {}): RateDraft => ({
  id: 'd1',
  status: 'DRAFT',
  vendorId: 'v1',
  vendor: 'Maa Durga Logistics',
  messageText: 'rate 42000 loading extra',
  waMessageId: 'm1',
  conversationId: 'c1',
  placementId: 'p1',
  enquiryId: null,
  ratePaise: 4_200_000,
  qtyAvailable: null,
  remarks: null,
  method: 'RULES',
  confidence: 0.9,
  candidates: [
    {
      kind: 'placement',
      id: 'p1',
      number: 'PL-1042',
      route: 'Mumbai - Delhi',
      vehicle: '32ft MXL',
      qty: 2,
    },
  ],
  outlier: {
    level: 'NONE',
    direction: null,
    variancePct: 2,
    referencePaise: 4_100_000,
    sampleSize: 12,
  },
  isOutlier: false,
  quoteId: null,
  createdAt: '2026-12-03T10:00:00Z',
  ...over,
});

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/*', element: <AntdApp>{ui}</AntdApp> }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const list = (rows: RateDraft[]) => ({
  data: { data: rows, meta: { page: 1, pageSize: 20, total: rows.length, totalPages: 1 } },
});

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['wa.inbox', 'wa.reply', 'quotes.assist'] },
    status: 'authenticated',
  });
  get.mockResolvedValue(list([draft()]));
  post.mockResolvedValue({ data: { quoteId: 'q1' } });
});

describe('rate drafts', () => {
  it('never creates a quote just by showing a draft', async () => {
    renderIn(<RateDraftsPage />);
    expect(await screen.findByText('Maa Durga Logistics')).toBeInTheDocument();
    expect(screen.getByText(/only a draft/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('confirm posts the draft to /quotes/from-whatsapp with the person-checked rate', async () => {
    renderIn(<RateDraftsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Confirm as quote/ }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0]![0]).toBe('/quotes/from-whatsapp');
    expect(post.mock.calls[0]![1]).toMatchObject({ draftId: 'd1', placementId: 'p1' });
    expect(post.mock.calls[0]![1]).not.toHaveProperty('ratePaise');
    expect(post.mock.calls[0]![2].headers['Idempotency-Key']).toBeTruthy();
  });

  it('dismiss asks first and creates no quote', async () => {
    renderIn(<RateDraftsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Dismiss/ }));
    await userEvent.click((await screen.findAllByRole('button', { name: /Dismiss/ })).at(-1)!);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/wa/rate-drafts/d1/dismiss']);
  });

  it('flags an outlier against the benchmark and needs a second confirm for a strong one', async () => {
    get.mockResolvedValue(
      list([
        draft({
          outlier: {
            level: 'STRONG',
            direction: 'HIGH',
            variancePct: 80,
            referencePaise: 2_300_000,
            sampleSize: 9,
          },
          isOutlier: true,
        }),
      ]),
    );
    post.mockImplementation((_u: string, body: Record<string, unknown>) =>
      body.confirmOutlier
        ? Promise.resolve({ data: { quoteId: 'q1' } })
        : Promise.reject(
            new AppError({
              status: 409,
              code: 'CONFIRMATION_REQUIRED',
              params: { reason: 'OUTLIER_STRONG', variancePct: 80 },
            }),
          ),
    );
    renderIn(<RateDraftsPage />);
    expect(await screen.findByTestId('outlier-flag')).toHaveTextContent(/80% above the average/);
    await userEvent.click(screen.getByRole('button', { name: /Confirm as quote/ }));
    await screen.findByText('This rate is far from normal');
    expect(post).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Confirm anyway' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1]![1]).toMatchObject({ confirmOutlier: true });
  });

  it('asks which requirement when the reply could belong to several', async () => {
    get.mockResolvedValue(
      list([
        draft({
          placementId: null,
          candidates: [
            { kind: 'placement', id: 'p1', number: 'PL-1', route: 'A - B', vehicle: 'x', qty: 1 },
            { kind: 'enquiry', id: 'e2', number: 'EN-2', route: 'C - D', vehicle: 'y', qty: 1 },
          ],
        }),
      ]),
    );
    renderIn(<RateDraftsPage />);
    const confirm = await screen.findByRole('button', { name: /Confirm as quote/ });
    expect(confirm).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/EN-2/));
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toMatchObject({ enquiryId: 'e2' });
  });

  it('hides confirm and dismiss without the permissions', async () => {
    useAuthStore.setState({
      me: { id: 'u', name: 'U', permissions: ['wa.inbox'] },
      status: 'authenticated',
    });
    renderIn(<RateDraftsPage />);
    await screen.findByText('Maa Durga Logistics');
    expect(screen.queryByRole('button', { name: /Confirm as quote/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Dismiss/ })).toBeNull();
  });

  it('shows the empty state', async () => {
    get.mockResolvedValue(list([]));
    renderIn(<RateDraftsPage />);
    expect(await screen.findByText('No rate drafts waiting.')).toBeInTheDocument();
  });
});

describe('send quote link', () => {
  it('issues a link for the vendor and requirement, then copies it', async () => {
    post.mockResolvedValue({
      data: { url: 'https://app.test/q/ABC', token: 'ABC', expiresAt: '2026-12-05T10:00:00Z' },
    });
    renderIn(<SendQuoteLinkButton vendorId="v1" vendorName="Maa Durga" placementId="p1" />);
    await userEvent.click(screen.getByRole('button', { name: /Send quote link/ }));
    expect((await screen.findAllByDisplayValue('https://app.test/q/ABC')).length).toBeGreaterThan(
      0,
    );
    expect(post.mock.calls[0]![0]).toBe('/quote-links');
    expect(post.mock.calls[0]![1]).toEqual({ vendorId: 'v1', placementId: 'p1' });
    await userEvent.click(screen.getByRole('button', { name: /Copy link/ }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith('https://app.test/q/ABC'));
    const wa = screen.getByRole('link', { name: /WhatsApp/ });
    expect(wa.getAttribute('href')).toContain('https://wa.me/?text=');
  });

  it('is absent without quotes.assist', () => {
    useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
    renderIn(<SendQuoteLinkButton vendorId="v1" placementId="p1" />);
    expect(screen.queryByRole('button', { name: /Send quote link/ })).toBeNull();
  });
});
