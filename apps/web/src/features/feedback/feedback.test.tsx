import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a) },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import FeedbackPage from './FeedbackPage';
import LeaderboardPage from './LeaderboardPage';

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/*', element: <AntdApp>{ui}</AntdApp> }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['feedback.view', 'scores.league'] },
    status: 'authenticated',
  });
});

describe('feedback and leaderboard', () => {
  it('lists ratings with the average and marks low ratings in words', async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve(
        url === '/feedback'
          ? {
              data: {
                data: [
                  {
                    id: 'f1',
                    rating: 2,
                    comment: 'Truck was late',
                    alertRaised: true,
                    receivedAt: '2026-12-02T10:00:00Z',
                    client: { id: 'c1', name: 'Tata Steel' },
                    placement: { id: 'p1', number: 'PL-1042', branchId: 'b1', ownerId: 'e1' },
                  },
                ],
                meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
                summary: { count: 1, average: 2, byRating: { 1: 0, 2: 1, 3: 0, 4: 0, 5: 0 } },
              },
            }
          : { data: { data: [], meta: {} } },
      ),
    );
    renderIn(<FeedbackPage />);
    expect(await screen.findByText('Tata Steel')).toBeInTheDocument();
    expect(screen.getByText('Truck was late')).toBeInTheDocument();
    expect(screen.getByText('Low rating')).toBeInTheDocument();
    expect(screen.getByText('1 rating')).toBeInTheDocument();
  });

  it('ranks vendors without rates and explains who is not ranked', async () => {
    get.mockResolvedValue({
      data: {
        month: '2026-11',
        minTrips: 5,
        asOf: null,
        source: 'snapshot',
        notRankedCount: 2,
        top: [
          {
            rank: 1,
            vendorId: 'v1',
            firm: 'Maa Durga Logistics',
            score: 91.2,
            trips: 14,
            components: { response: 90, price: 88, reliability: 95 },
          },
        ],
      },
    });
    renderIn(<LeaderboardPage />);
    expect(await screen.findByText('Maa Durga Logistics')).toBeInTheDocument();
    expect(screen.getByText(/fewer than 5 trips/)).toBeInTheDocument();
    expect(screen.getByText('2 vendors are not ranked yet.')).toBeInTheDocument();
    expect(screen.queryByText(/₹/)).toBeNull();
  });
});
