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

import { RequirePermission } from '@/app/guards';
import { mapsKey } from './api';
import MapsPage from './MapsPage';

const points = {
  data: {
    vendors: [
      {
        id: 'v1',
        firm: 'Maa Durga Logistics',
        type: 'BROKER',
        score: 82,
        branchId: 'b1',
        location: 'Mumbai',
        lat: 19,
        lng: 72.8,
      },
    ],
    requirements: [
      {
        kind: 'PLACEMENT',
        id: 'p1',
        number: 'PL-1042',
        status: 'POSTED',
        branchId: 'b1',
        origin: { name: 'Mumbai', lat: 19, lng: 72.8 },
        destination: { name: 'Delhi', lat: 28.6, lng: 77.2 },
      },
    ],
    notOnMap: [{ kind: 'VENDOR', id: 'v9', label: 'No Pin Traders' }],
  },
};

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
  vi.unstubAllEnvs();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['maps.view'] },
    status: 'authenticated',
  });
  get.mockResolvedValue(points);
});

describe('maps', () => {
  it('without a browser key shows "maps not configured" and the list fallback', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', '');
    expect(mapsKey()).toBeUndefined();
    renderIn(<MapsPage />);
    expect(await screen.findByTestId('maps-disabled')).toHaveTextContent('Maps are not configured');
    expect(await screen.findByText('Maa Durga Logistics')).toBeInTheDocument();
    expect(screen.getByText('PL-1042')).toBeInTheDocument();
    expect(screen.getByText('Posted')).toBeInTheDocument();
    expect(screen.queryByText('POSTED')).toBeNull();
    expect(screen.getByText(/1 item has no location/)).toBeInTheDocument();
    expect(screen.getByText('No Pin Traders')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Map of vendors/ })).toBeNull();
  });

  it('sends the filters to the API', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', '');
    renderIn(<MapsPage />);
    await screen.findByText('Maa Durga Logistics');
    expect(get).toHaveBeenCalledWith('/geo/map-points', {
      params: { kind: 'all', vendorType: undefined, branchId: undefined },
    });
  });

  it('shows the empty state when there is nothing to plot', async () => {
    get.mockResolvedValue({ data: { vendors: [], requirements: [], notOnMap: [] } });
    renderIn(<MapsPage />);
    expect(await screen.findByText('Nothing to show on the map yet.')).toBeInTheDocument();
  });

  it('is guarded by maps.view: others get the 403 page', async () => {
    useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
    renderIn(
      <RequirePermission perm={['maps.view']}>
        <MapsPage />
      </RequirePermission>,
    );
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
