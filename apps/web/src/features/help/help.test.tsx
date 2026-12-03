import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '@/i18n';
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

import { GuidedTour } from './GuidedTour';
import { screenKeyFor } from './api';

const tour = (show: boolean) => ({
  data: {
    tour: {
      code: 'tour.web.v1',
      version: 1,
      seen: !show,
      status: null,
      show,
      helpdeskPhone: null,
      steps: [
        { n: 1, screen: 'A', text: 'Your area at a glance.' },
        { n: 2, screen: 'B', text: 'Approvals in one tap.' },
      ],
    },
  },
});

function renderTour() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <AntdApp>
          <GuidedTour />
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
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
  post.mockResolvedValue({ data: {} });
});

describe('guided tour', () => {
  it('opens on first login, steps through and records DONE once', async () => {
    get.mockResolvedValue(tour(true));
    renderTour();
    expect(await screen.findByText('Your area at a glance.')).toBeInTheDocument();
    expect(get.mock.calls[0]![1]).toEqual({ params: { app: 'web', lang: 'en' } });
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Approvals in one tap.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0]![0]).toBe('/help/tour/tour.web.v1/finish');
    expect(post.mock.calls[0]![1]).toEqual({ status: 'DONE' });
    await waitFor(() => expect(screen.queryByText('Approvals in one tap.')).toBeNull());
  });

  it('can be skipped at any step and records SKIPPED', async () => {
    get.mockResolvedValue(tour(true));
    renderTour();
    await screen.findByText('Your area at a glance.');
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toEqual({ status: 'SKIPPED' });
    await waitFor(() => expect(screen.queryByText('Your area at a glance.')).toBeNull());
  });

  it('does not show again once the server says it was seen', async () => {
    get.mockResolvedValue(tour(false));
    renderTour();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByText('Your area at a glance.')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('guided tour language', () => {
  it('asks for the web tour in the current UI language', async () => {
    await setLanguage('hi');
    get.mockResolvedValue(tour(false));
    renderTour();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0]![1]).toEqual({ params: { app: 'web', lang: 'hi' } });
    await setLanguage('en');
  });
});

describe('screen help key', () => {
  it('maps screens to the web handbook videos and defaults to the portal tour', () => {
    expect(screenKeyFor('/rates')).toBe('V-W-08');
    expect(screenKeyFor('/admin/audit')).toBe('V-W-13');
    expect(screenKeyFor('/something/else')).toBe('V-W-01');
  });
});
