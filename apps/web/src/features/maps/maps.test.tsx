import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { forwardRef, useEffect } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

// Google Maps is not loaded in tests: the wrapper and the clusterer are replaced by recording fakes.
const fakeMap = { fake: 'map' };
type FakeMarker = { opts: Record<string, unknown> };
const clusterers: {
  opts: { renderer: { render: (c: { count: number; position: object }) => unknown } };
  addMarkers: ReturnType<typeof vi.fn>;
  clearMarkers: ReturnType<typeof vi.fn>;
  setMap: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock('@googlemaps/markerclusterer', () => ({
  MarkerClusterer: vi.fn(function (this: object, opts) {
    const c = { opts, addMarkers: vi.fn(), clearMarkers: vi.fn(), setMap: vi.fn() };
    clusterers.push(c);
    Object.assign(this, c);
  }),
}));
vi.mock('@vis.gl/react-google-maps', () => ({
  APIProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  Map: ({ children }: { children: React.ReactNode }) => <div data-testid="gmap">{children}</div>,
  useMap: () => fakeMap,
  InfoWindow: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="info">{children}</div>
  ),
  Marker: forwardRef<FakeMarker, { title: string; icon: { url: string }; onClick: () => void }>(
    function Marker(props, ref) {
      useEffect(() => {
        const m = { opts: props };
        if (typeof ref === 'function') ref(m);
        return () => {
          if (typeof ref === 'function') ref(null);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [ref]);
      return <button onClick={props.onClick}>{`pin ${props.title}`}</button>;
    },
  ),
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

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('clusters vendors and requirement pins in separate clusterers and still opens the pin info window', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', 'test-key');
    clusterers.length = 0;
    class Size {
      constructor(
        public width: number,
        public height: number,
      ) {}
    }
    class Point extends Size {}
    class GMarker {
      static MAX_ZINDEX = 1000000;
      constructor(public opts: Record<string, unknown>) {}
    }
    vi.stubGlobal('google', { maps: { Size, Point, Marker: GMarker } });
    renderIn(<MapsPage />);
    expect(await screen.findByTestId('gmap')).toBeInTheDocument();

    // one clusterer per kind, each given only its own markers (1 vendor; origin and destination of 1 requirement)
    await vi.waitFor(() => expect(clusterers).toHaveLength(2));
    const [vendors, reqs] = clusterers;
    await vi.waitFor(() => {
      expect(vendors!.addMarkers.mock.calls.at(-1)?.[0]).toHaveLength(1);
      expect(reqs!.addMarkers.mock.calls.at(-1)?.[0]).toHaveLength(2);
    });

    // cluster icons differ by shape-and-label, not colour alone, and carry the count and an accessible title
    const v = vendors!.opts.renderer.render({ count: 12, position: {} }) as FakeMarker;
    const r = reqs!.opts.renderer.render({ count: 1204, position: {} }) as FakeMarker;
    const vSvg = decodeURIComponent((v.opts.icon as { url: string }).url);
    const rSvg = decodeURIComponent((r.opts.icon as { url: string }).url);
    expect(vSvg).toContain('<rect');
    expect(vSvg).toContain('V 12');
    expect(rSvg).toContain('<ellipse');
    expect(rSvg).toContain('R 1204');
    expect(v.opts.title).toBe('12 vendors, click to zoom in');
    expect(r.opts.title).toBe('1204 requirement pins, click to zoom in');

    // a single pin still opens the info window with the link
    expect(screen.queryByTestId('info')).toBeNull();
    fireEvent.click(screen.getByText('pin PL-1042: Delhi'));
    const info = await screen.findByTestId('info');
    expect(info).toHaveTextContent('PL-1042');
    expect(info).toHaveTextContent('Mumbai - Delhi');
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/placements/p1');
    expect(screen.getByTestId('maps-legend')).toHaveTextContent('V = vendors');

    // a filter change replaces the data: the info window of a pin that may be gone closes
    get.mockResolvedValue({ data: { vendors: [], requirements: [], notOnMap: [] } });
    fireEvent.click(screen.getByText('Vendors', { selector: '.ant-segmented-item-label' }));
    await vi.waitFor(() => expect(screen.queryByTestId('info')).toBeNull());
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
