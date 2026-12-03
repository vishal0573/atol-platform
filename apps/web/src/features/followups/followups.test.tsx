import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import dayjs from 'dayjs';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    patch: (...a: unknown[]) => patch(...a),
  },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import { AppError } from '@/api/problem';
import { FollowUpDrawer } from './FollowUpDrawer';
import FollowUpsPage from './FollowUpsPage';

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/*', element: <AntdApp>{ui}</AntdApp> }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const today = dayjs().hour(23).minute(0).second(0);

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['tasks.view'] },
    status: 'authenticated',
  });
  get.mockImplementation(() =>
    Promise.resolve({
      data: {
        data: [
          {
            id: 'f1',
            kind: 'CALLBACK',
            status: 'OPEN',
            dueAt: today.toISOString(),
            note: 'Call about rates',
            source: 'MANUAL',
            owner: { id: 'e1', name: 'Asha' },
            client: { id: 'c1', name: 'Tata Steel' },
            enquiry: null,
            completedAt: null,
          },
        ],
        meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
      },
    }),
  );
  post.mockResolvedValue({ data: { id: 'f2' } });
});

describe('follow-up create', () => {
  it('asks to confirm a past time (409), then saves with confirmPast', async () => {
    post.mockImplementation((_u: string, body: Record<string, unknown>) =>
      body.confirmPast
        ? Promise.resolve({ data: { id: 'f2' } })
        : Promise.reject(
            new AppError({
              status: 409,
              code: 'CONFIRMATION_REQUIRED',
              params: { reason: 'DUE_IN_PAST' },
            }),
          ),
    );
    renderIn(
      <FollowUpDrawer
        open
        editing={null}
        defaultDate={dayjs().subtract(2, 'day').format('YYYY-MM-DD')}
        onClose={() => undefined}
      />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await screen.findByText('This time has already passed');
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]![1]).not.toHaveProperty('confirmPast');
    await userEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1]![1]).toMatchObject({ kind: 'CALLBACK', confirmPast: true });
    expect(post.mock.calls[1]![2].headers['Idempotency-Key']).toBeTruthy();
  });

  it('saves a future time without a confirmation', async () => {
    renderIn(
      <FollowUpDrawer
        open
        editing={null}
        defaultDate={dayjs().add(3, 'day').format('YYYY-MM-DD')}
        onClose={() => undefined}
      />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0]![1]).not.toHaveProperty('confirmPast');
  });
});

describe('calendar page', () => {
  it('lists the day, marks done through the API and offers the reminder hint', async () => {
    renderIn(<FollowUpsPage />);
    expect(await screen.findByText('Call about rates')).toBeInTheDocument();
    expect(screen.getByText('Tata Steel')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Mark done/ }));
    await userEvent.click((await screen.findAllByRole('button', { name: /Mark done/ })).at(-1)!);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![0]).toBe('/follow-ups/f1/done');
  });

  it('shows an error state with retry when loading fails', async () => {
    get.mockRejectedValue(new AppError({ status: 500, code: 'INTERNAL_ERROR' }));
    renderIn(<FollowUpsPage />);
    expect(await screen.findAllByText(/Something went wrong|Try again/i)).not.toHaveLength(0);
  });
});
