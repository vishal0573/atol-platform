import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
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

import LegacyPage from './LegacyPage';
import type { LegacyStatus, OutstandingPage, SyncLog } from './api';

const asUser = (permissions: string[], fieldGroups: string[] = []) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups },
    status: 'authenticated',
  });

const status = (over: Partial<LegacyStatus> = {}): LegacyStatus => ({
  mode: 'api',
  enabled: true,
  apiConfigured: true,
  balanceSync: { lastSyncAt: '2026-12-04T05:00:00Z', stale: false, staleAfterHours: 24 },
  entities: [
    {
      entity: 'outstanding',
      direction: 'INBOUND',
      lastStatus: 'FAILED',
      lastRunAt: '2026-12-04T05:00:00Z',
      lastError: 'LEGACY_HTTP_503',
      lastOkAt: null,
      failed24h: 1,
    },
  ],
  tokens: { issued: 3, consumed: 5, closed: 1, rejected24h: 2 },
  ...over,
});

const log = (over: Partial<SyncLog> = {}): SyncLog => ({
  id: 'l1',
  direction: 'INBOUND',
  mode: 'API',
  entity: 'outstanding',
  status: 'FAILED',
  recordsTotal: 0,
  recordsOk: 0,
  recordsFailed: 0,
  fileName: null,
  startedAt: '2026-12-04T05:00:00Z',
  finishedAt: '2026-12-04T05:30:00Z',
  error: 'LEGACY_HTTP_503',
  trigger: 'SCHEDULE',
  attempt: 4,
  maxAttempts: 4,
  retryOfId: null,
  nextRetryAt: null,
  errors: null,
  ...over,
});

const outstanding: OutstandingPage = {
  data: [
    {
      id: 'c1',
      name: 'Shree Cement',
      code: 'SC01',
      available: true,
      outstandingPaise: 12_500_000,
      syncedAt: '2026-12-02T05:00:00Z',
      stale: true,
    },
    {
      id: 'c2',
      name: 'New Client',
      code: null,
      available: false,
      outstandingPaise: null,
      syncedAt: null,
      stale: true,
    },
  ],
  meta: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
  staleAfterHours: 24,
};

let statusBody: LegacyStatus = status();
let logs: SyncLog[] = [log()];

function mockApi() {
  get.mockImplementation((url: string) => {
    if (url === '/integration/legacy/status') return Promise.resolve({ data: statusBody });
    if (url === '/integration/legacy/sync-logs')
      return Promise.resolve({
        data: { data: logs, meta: { page: 1, pageSize: 25, total: logs.length, totalPages: 1 } },
      });
    if (url === '/integration/legacy/access-logs')
      return Promise.resolve({
        data: {
          data: [
            {
              id: 'a1',
              at: '2026-12-04T05:00:00Z',
              kind: 'TOKEN_VALIDATE',
              outcome: 'REJECTED',
              reason: 'USED',
              ip: '10.0.0.5',
              tokenHint: 'AB12',
            },
          ],
          meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
        },
      });
    if (url === '/integration/legacy/outstanding') return Promise.resolve({ data: outstanding });
    return Promise.resolve({ data: {} });
  });
  post.mockResolvedValue({ data: log({ id: 'l2', status: 'RUNNING', trigger: 'RETRY' }) });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <AntdApp>
          <LegacyPage />
        </AntdApp>
      ),
    },
  ]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  statusBody = status();
  logs = [log()];
  asUser(['integration.view', 'integration.manage', 'clients.view'], ['outstanding']);
  mockApi();
});

describe('legacy integration monitor', () => {
  it('says so when the integration is off', async () => {
    statusBody = status({ enabled: false, mode: 'off' });
    renderPage();
    expect(await screen.findByText('The legacy integration is switched off')).toBeInTheDocument();
  });

  it('warns that the balance feed is stale', async () => {
    statusBody = status({
      balanceSync: { lastSyncAt: '2026-12-02T05:00:00Z', stale: true, staleAfterHours: 24 },
    });
    renderPage();
    expect(await screen.findByText('Client outstanding is out of date')).toBeInTheDocument();
  });

  it('retries a failed item with an idempotency key, once, with confirmation', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Sync log' }));
    const retry = await screen.findByRole('button', { name: /Retry/ });
    await userEvent.click(retry);
    const popup = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('.ant-popover');
      if (!el) throw new Error('no confirmation');
      return el;
    });
    await userEvent.click(within(popup).getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const call = post.mock.calls[0]!;
    expect(call[0]).toBe('/integration/legacy/sync-logs/l1/retry');
    expect(call[2].headers['Idempotency-Key']).toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('shows no retry button without integration.manage, and none for finished runs', async () => {
    asUser(['integration.view']);
    logs = [log(), log({ id: 'l3', status: 'OK', error: null })];
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Sync log' }));
    await screen.findAllByText('Client outstanding');
    expect(screen.queryByRole('button', { name: /Retry/ })).not.toBeInTheDocument();
  });

  it('lists the token log with the reason and only the token hint', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Token log' }));
    expect(await screen.findByText('Already used')).toBeInTheDocument();
    expect(screen.getByText('…AB12')).toBeInTheDocument();
  });

  it('shows outstanding read-only with a stale tag and "Not available" instead of zero', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Outstanding' }));
    expect(await screen.findByText('Shree Cement')).toBeInTheDocument();
    expect(screen.getByText('₹1,25,000')).toBeInTheDocument();
    expect(screen.getByText('Stale')).toBeInTheDocument();
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /outstanding/i })).not.toBeInTheDocument();
  });

  it('hides the Outstanding tab from roles without the outstanding field group', async () => {
    asUser(['integration.view', 'clients.view'], []);
    renderPage();
    await screen.findByRole('tab', { name: 'Sync log' });
    expect(screen.queryByRole('tab', { name: 'Outstanding' })).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith('/integration/legacy/outstanding', expect.anything());
  });

  it('shows the permission-denied state on 403', async () => {
    get.mockRejectedValue(new AppError({ status: 403, code: 'FORBIDDEN' }));
    renderPage();
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
  });

  it('shows an error with a retry button when the status cannot be loaded', async () => {
    get.mockRejectedValueOnce(new AppError({ status: 500, code: 'INTERNAL_ERROR' }));
    renderPage();
    const btn = await screen.findByRole('button', { name: /Try again/ });
    await userEvent.click(btn);
    expect(await screen.findByRole('tab', { name: 'Overview' })).toBeInTheDocument();
  });

  it('shows the empty state when no sync has run', async () => {
    logs = [];
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Sync log' }));
    expect(await screen.findByText('No sync has run yet')).toBeInTheDocument();
  });
});
