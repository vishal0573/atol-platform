import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import { POLL_EVERY_MS, RouteRecalculate } from './RouteRecalculate';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });
const res = (o: object) => ({
  data: {
    routeId: 'r1',
    distanceKm: 150,
    source: 'GOOGLE',
    fetchedAt: 'A',
    queued: false,
    enabled: true,
    ...o,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['masters.manage']);
});
afterEach(() => vi.useRealTimers());

describe('RouteRecalculate', () => {
  it('is hidden without masters.manage', () => {
    asUser(['masters.view']);
    renderWithProviders(<RouteRecalculate routeId="r1" />);
    expect(screen.queryByRole('button', { name: /recalculate/i })).toBeNull();
  });

  it('polls the queued lookup and shows the new km and source', async () => {
    const onUpdated = vi.fn();
    get
      .mockResolvedValueOnce(
        res({ queued: true, fetchedAt: 'A', distanceKm: 100, source: 'MANUAL' }),
      )
      .mockResolvedValueOnce(res({ fetchedAt: 'A', distanceKm: 100, source: 'MANUAL' }))
      .mockResolvedValueOnce(res({ fetchedAt: 'B', distanceKm: 1250, source: 'GOOGLE' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithProviders(<RouteRecalculate routeId="r1" onUpdated={onUpdated} />);
    await user.click(screen.getByRole('button', { name: /recalculate distance/i }));
    expect(get.mock.calls[0]?.[1]).toEqual({ params: { routeId: 'r1', refresh: true } });
    expect(await screen.findByText(/recalculating the distance/i)).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 2 + 50));
    expect(
      await screen.findByText(/distance updated to 1,250 km \(source: Maps\)/i),
    ).toBeInTheDocument();
    expect(onUpdated).toHaveBeenCalledWith(1250);
  });

  it('says maps are not configured when the service is off', async () => {
    get.mockResolvedValue(res({ enabled: false }));
    const user = userEvent.setup();
    renderWithProviders(<RouteRecalculate routeId="r1" />);
    await user.click(screen.getByRole('button', { name: /recalculate distance/i }));
    expect(await screen.findByText(/maps are not set up/i)).toBeInTheDocument();
  });

  it('treats PROVIDER_UNAVAILABLE as not configured', async () => {
    const err = new AxiosError('x', '503', undefined, undefined, {
      status: 503,
      data: { type: 't', title: 'x', status: 503, code: 'PROVIDER_UNAVAILABLE', detail: 'd' },
    } as never);
    get.mockRejectedValue(err);
    const user = userEvent.setup();
    renderWithProviders(<RouteRecalculate routeId="r1" />);
    await user.click(screen.getByRole('button', { name: /recalculate distance/i }));
    expect(await screen.findByText(/maps are not set up/i)).toBeInTheDocument();
  });

  it('shows an error with retry on other failures', async () => {
    get.mockRejectedValueOnce(new Error('network'));
    const user = userEvent.setup();
    renderWithProviders(<RouteRecalculate routeId="r1" />);
    await user.click(screen.getByRole('button', { name: /recalculate distance/i }));
    expect(await screen.findByText(/could not recalculate the distance/i)).toBeInTheDocument();
    get.mockResolvedValue(res({ distanceKm: 90 }));
    await user.click(screen.getByRole('button', { name: /try again|retry/i }));
    expect(await screen.findByText(/90 km/)).toBeInTheDocument();
  });
});
