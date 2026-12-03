import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
let handlers: Record<string, (p: unknown) => void> = {};
vi.mock('@/features/enquiries/live', () => ({
  useLiveEvents: (h: Record<string, (p: unknown) => void>) => {
    handlers = h;
    return { connected: true };
  },
}));

import { NotificationBell } from './NotificationBell';
import { notificationText } from './text';
import i18n from '@/i18n';
import type { NotificationItem } from './api';

const item = (over: Partial<NotificationItem> = {}): NotificationItem => ({
  id: 'n1',
  type: 'wa.budget',
  titleKey: 'notif.wa.budget_80.title',
  bodyKey: 'notif.wa.budget_80.body',
  params: { percent: 80, month: '2026-12' },
  severity: 'WARN',
  entityType: null,
  entityId: null,
  deepLink: '/settings/whatsapp/cost',
  requiresAck: false,
  acknowledgedAt: null,
  readAt: null,
  createdAt: '2026-12-03T10:00:00Z',
  ...over,
});

let unread = 2;
function mockApi() {
  get.mockImplementation((url: string) => {
    if (url === '/me/notifications/unread-count')
      return Promise.resolve({ data: { unreadCount: unread } });
    if (url === '/me/notifications')
      return Promise.resolve({
        data: {
          data: [item(), item({ id: 'n2' })],
          meta: { nextCursor: null, limit: 8, unreadCount: unread },
        },
      });
    return Promise.resolve({ data: {} });
  });
  post.mockImplementation((url: string) => {
    if (url === '/me/notifications/read-all') unread = 0;
    return Promise.resolve({ data: {} });
  });
}

function renderBell() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <AntdApp>
          <NotificationBell />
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
  unread = 2;
  handlers = {};
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
  mockApi();
});

describe('notification text', () => {
  it('resolves API keys with params in the viewer language and never leaves an item blank', async () => {
    await i18n.changeLanguage('en');
    expect(notificationText(item(), i18n.t.bind(i18n)).title).toBe('WhatsApp budget 80% used');
    const unknown = notificationText(
      item({ titleKey: 'notif.nope.title', bodyKey: null }),
      i18n.t.bind(i18n),
    );
    expect(unknown.title).toContain('WhatsApp budget');
    await i18n.changeLanguage('hi');
    expect(notificationText(item(), i18n.t.bind(i18n)).title).not.toBe('WhatsApp budget 80% used');
    await i18n.changeLanguage('en');
  });
});

describe('NotificationBell', () => {
  it('shows the unread count and follows socket events', async () => {
    const { container } = renderBell();
    await waitFor(() => expect(screen.getByTitle('2')).toBeInTheDocument());
    act(() => handlers['notification.new']?.({ ...item({ id: 'n3' }), unreadCount: 3 }));
    await waitFor(() => expect(screen.getByTitle('3')).toBeInTheDocument());
    act(() => handlers['notification.count']?.({ unreadCount: 0 }));
    await waitFor(() =>
      expect(container.querySelector('.ant-badge-count[data-show="true"]')).toBeNull(),
    );
  });

  it('marks all read from the dropdown and the badge clears', async () => {
    const { container } = renderBell();
    await waitFor(() => expect(screen.getByTitle('2')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    expect(await screen.findAllByTestId('notification-item')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: /Mark all as read/ }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/me/notifications/read-all', {}, expect.anything()),
    );
    await waitFor(() =>
      expect(container.querySelector('.ant-badge-count[data-show="true"]')).toBeNull(),
    );
  });
});
