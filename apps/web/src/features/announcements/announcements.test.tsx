import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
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

import { AppError } from '@/api/problem';
import { AnnouncementBanner } from './AnnouncementsHeader';
import AnnouncementsPage from './AnnouncementsPage';
import { ComposeDrawer } from './ComposeDrawer';
import { ReadReceiptsDrawer } from './ReadReceipts';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions }, status: 'authenticated' });

function renderIn(ui: React.ReactElement, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/*', element: <AntdApp>{ui}</AntdApp> }], {
    initialEntries: [path],
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const feed = (items: object[], unreadCount = items.length) => ({
  data: {
    data: items,
    meta: { page: 1, pageSize: 25, total: items.length, totalPages: 1, unreadCount },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['announce.send']);
  get.mockImplementation((url: string) => {
    if (url === '/lookups/branches')
      return Promise.resolve({
        data: { data: [{ id: 'b1', code: 'MUM', name: 'Mumbai' }], meta: {} },
      });
    if (url === '/announcements/a1/reads')
      return Promise.resolve({
        data: {
          data: [
            {
              kind: 'STAFF',
              name: 'Asha Rao',
              branchId: 'b1',
              read: true,
              readAt: '2026-12-03T10:00:00Z',
            },
            { kind: 'PARTNER', name: 'Maa Durga', branchId: 'b1', read: false, readAt: null },
          ],
          meta: {
            page: 1,
            pageSize: 25,
            total: 2,
            totalPages: 1,
            counts: { total: 7, read: 4, unread: 3 },
          },
        },
      });
    if (url === '/announcements') return Promise.resolve(feed([]));
    return Promise.resolve({ data: {} });
  });
  post.mockResolvedValue({ data: { id: 'new1' } });
});

describe('compose', () => {
  it('asks before sending without Hindi, then sends once with confirmNoHindi', async () => {
    post.mockImplementation((url: string, body: Record<string, unknown>) =>
      url === '/announcements' && !body.confirmNoHindi
        ? Promise.reject(
            new AppError({
              status: 409,
              code: 'CONFIRMATION_REQUIRED',
              params: { reason: 'NO_HINDI' },
            }),
          )
        : Promise.resolve({ data: { id: 'new1' } }),
    );
    renderIn(<ComposeDrawer open onClose={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Title (English)'), 'Holiday notice');
    await userEvent.type(screen.getByLabelText('Message (English)'), 'Office closed on Friday');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Send without Hindi?');
    expect(post).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Send in English only' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1]![1]).toMatchObject({
      title: 'Holiday notice',
      confirmNoHindi: true,
      audience: { staff: { all: true } },
    });
    expect(post.mock.calls[1]![2].headers['Idempotency-Key']).toBeTruthy();
  });

  it('sends EN and HI text together without a warning', async () => {
    renderIn(<ComposeDrawer open onClose={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Title (English)'), 'Holiday');
    await userEvent.type(screen.getByLabelText('Message (English)'), 'Closed');
    await userEvent.type(screen.getByLabelText('Title (Hindi)'), 'छुट्टी');
    await userEvent.type(screen.getByLabelText('Message (Hindi)'), 'बंद रहेगा');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toMatchObject({ titleHi: 'छुट्टी', bodyHi: 'बंद रहेगा' });
    expect(post.mock.calls[0]![1]).not.toHaveProperty('confirmNoHindi');
  });

  it('refuses an empty title', async () => {
    renderIn(<ComposeDrawer open onClose={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(await screen.findAllByText('This field is required.')).not.toHaveLength(0);
    expect(post).not.toHaveBeenCalled();
  });
});

describe('read receipts', () => {
  it('shows read, unread and total counts and reminds only on request', async () => {
    renderIn(<ReadReceiptsDrawer id="a1" title="Holiday" onClose={() => undefined} />);
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    const stat = (label: string) =>
      screen.getAllByText(label)[0]!.closest('.ant-statistic') as HTMLElement;
    expect(within(stat('Total')).getByText('7')).toBeInTheDocument();
    expect(within(stat('Read')).getByText('4')).toBeInTheDocument();
    expect(within(stat('Not read')).getByText('3')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue({ data: { id: 'a1', reminded: 3 } });
    await userEvent.click(screen.getByRole('button', { name: /Remind unread/ }));
    await waitFor(() => expect(post.mock.calls[0]![0]).toBe('/announcements/a1/remind'));
  });
});

describe('inbox and banner', () => {
  it('banner offers Mark as read and writes the receipt', async () => {
    get.mockImplementation(() =>
      Promise.resolve(
        feed([
          {
            id: 'a9',
            title: 'New rates',
            body: 'Please read',
            publishedAt: null,
            requireRead: true,
            hasAttachment: false,
            read: false,
          },
        ]),
      ),
    );
    renderIn(<AnnouncementBanner />);
    expect(await screen.findByText('New rates')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    await waitFor(() => expect(post.mock.calls[0]![0]).toBe('/announcements/a9/read'));
  });

  it('hides the composer from people without announce.send', async () => {
    asUser([]);
    renderIn(<AnnouncementsPage />);
    await screen.findByText('No announcements yet.');
    expect(screen.queryByRole('button', { name: /New announcement/ })).toBeNull();
    expect(screen.queryByText('Sent by me')).toBeNull();
  });

  it('shows the composer to senders', async () => {
    renderIn(<AnnouncementsPage />);
    expect(await screen.findByRole('button', { name: /New announcement/ })).toBeInTheDocument();
  });
});
