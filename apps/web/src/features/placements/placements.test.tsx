import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import dayjs from 'dayjs';
import type { ReactElement } from 'react';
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
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('@/features/enquiries/live', () => ({ useRequirementLive: () => ({ connected: true }) }));

import { AppError } from '@/api/problem';
import type { Placement } from './api';
import PlacementDetailPage, { QuantityBar } from './PlacementDetailPage';
import { placementSchema } from './schemas';

const asUser = (permissions: string[], fieldGroups: string[] = []) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups },
    status: 'authenticated',
  });
const ALL = [
  'placements.view',
  'placements.allocate',
  'placements.confirm',
  'placements.complete',
  'placements.cancel',
];

function placement(over: Partial<Placement> = {}): Placement {
  return {
    id: 'p1',
    number: 'PLC-1',
    status: 'VENDOR_SELECTED',
    priority: 'NORMAL',
    overdue: false,
    qtyRequired: 3,
    loadingAt: '2026-12-20T08:00:00Z',
    loadingPoint: 'Andheri',
    unloadingPoint: 'Hinjewadi',
    quoteDeadlineAt: null,
    deadlineAt: '2026-12-19T08:00:00Z',
    remarks: null,
    internalRemarks: null,
    version: 4,
    clientId: 'c1',
    routeId: 'r1',
    vehicleTypeId: 'v1',
    client: { id: 'c1', name: 'Shree Ganesh' },
    branch: { id: 'b1', name: 'Mumbai' },
    owner: { id: 'o1', name: 'Owner' },
    route: {
      id: 'r1',
      origin: { id: 'a', name: 'Mumbai' },
      destination: { id: 'b', name: 'Pune' },
    },
    vehicleType: { id: 'v1', name: '14ft', category: 'OPEN' },
    reason: null,
    enquiry: null,
    source: 'DIRECT',
    quantities: {
      required: 3,
      confirmed: 1,
      selected: 1,
      completed: 0,
      pending: 1,
      consistent: true,
    },
    outcome: null,
    actions: ['derive', 'cancel'],
    allocations: [
      {
        id: 'a1',
        lineNo: 1,
        source: 'BROKER',
        vendorId: 'ven1',
        vehicleId: null,
        status: 'SELECTED',
        vehicleRegNo: null,
        driverName: null,
        driverMobile: null,
        reportingAt: null,
        detailsReceived: false,
        vendor: { id: 'ven1', firm: 'Maa Durga Logistics', type: 'BROKER' },
        ratePaise: 1250000,
      },
    ],
    createdAt: '2026-12-01T00:00:00Z',
    ...over,
  } as Placement;
}

function mockPlacement(p: Placement) {
  get.mockImplementation((url: string) => {
    if (url.endsWith('/timeline')) return Promise.resolve({ data: { data: [] } });
    if (url.endsWith('/recipients')) return Promise.resolve({ data: { preview: false, data: [] } });
    return Promise.resolve({ data: p });
  });
}

function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      {
        path: '/placements/:id',
        element: <AntdApp>{(<PlacementDetailPage />) as ReactElement}</AntdApp>,
      },
    ],
    { initialEntries: ['/placements/p1'] },
  );
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(ALL);
});

describe('placement form schema', () => {
  const ok = {
    clientId: 'c1',
    route: { originId: 'a', destinationId: 'b', routeId: 'r1' },
    vehicleTypeId: 'v1',
    qtyRequired: 2,
    loadingAt: dayjs().add(3, 'day').toISOString(),
    loadingPoint: 'Andheri depot',
    unloadingPoint: 'Hinjewadi',
    priority: 'NORMAL' as const,
  };
  const issues = (v: object) => {
    const r = placementSchema.safeParse({ ...ok, ...v });
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
  };
  it('accepts a valid placement', () => expect(issues({})).toEqual([]));
  it('rejects missing route, bad quantity and near-term reporting', () => {
    expect(
      issues({ route: { originId: 'a', destinationId: 'b', routeId: null } }).join(),
    ).toContain('route');
    expect(issues({ qtyRequired: 0 }).join()).toContain('qtyRequired');
    expect(issues({ qtyRequired: 501 }).join()).toContain('qtyRequired');
    expect(issues({ loadingAt: dayjs().add(10, 'minute').toISOString() }).join()).toContain(
      'loadingAt',
    );
  });
});

describe('QuantityBar', () => {
  it('renders the quantities', () => {
    render(<QuantityBar p={placement()} />);
    expect(screen.getByTestId('quantity-bar')).toBeInTheDocument();
  });
});

describe('PlacementDetailPage allocations', () => {
  it('shows MISSING_VEHICLE_DETAILS inline and keeps the dialog open', async () => {
    mockPlacement(placement());
    post.mockRejectedValue(
      new AppError({
        status: 422,
        code: 'MISSING_VEHICLE_DETAILS',
        fieldErrors: [{ field: 'vehicleRegNo', code: 'REQUIRED', message: 'x' }],
      }),
    );
    renderDetail();
    expect(await screen.findByText(/Maa Durga Logistics/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^(\S+ )?Confirm$/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    await userEvent.click(
      screen.getAllByRole('button', { name: /Confirm$/ }).at(-1) as HTMLElement,
    );
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]?.[0]).toBe('/placements/p1/allocations/1/confirm');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('confirm-all shows the missing-details alert', async () => {
    mockPlacement(placement());
    post.mockRejectedValue(new AppError({ status: 422, code: 'MISSING_VEHICLE_DETAILS' }));
    renderDetail();
    await screen.findByText(/Maa Durga Logistics/);
    await userEvent.click(screen.getByRole('button', { name: /Confirm all/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Vehicle details are missing/);
    expect(post.mock.calls[0]?.[0]).toBe('/placements/p1/confirm');
  });

  it('does not render a rate when the server removed it', async () => {
    const p = placement();
    delete (p.allocations[0] as { ratePaise?: number }).ratePaise;
    asUser(['placements.view', 'placements.confirm']);
    mockPlacement(p);
    renderDetail();
    await screen.findByText(/Maa Durga Logistics/);
    expect(screen.queryByText('Agreed rate')).not.toBeInTheDocument();
    expect(screen.queryByText(/12,50,000|12,500/)).not.toBeInTheDocument();
  });

  it('renders the vendor rate in Indian format when the server sent it', async () => {
    mockPlacement(placement());
    renderDetail();
    expect(await screen.findByText(/12,500/)).toBeInTheDocument();
  });

  it('actions follow actions[]: no cancel button when the server omits it', async () => {
    mockPlacement(placement({ actions: ['derive'] }));
    renderDetail();
    await screen.findByText(/Maa Durga Logistics/);
    expect(
      screen.queryByRole('button', { name: /Cancel placement|Cancel$/ }),
    ).not.toBeInTheDocument();
  });
  it('operations executive (view + allocate + confirm only): no Mark failed, Cancel or Extend', async () => {
    asUser(['placements.view', 'placements.allocate', 'placements.confirm']);
    mockPlacement(placement({ actions: ['derive', 'fail', 'cancel', 'complete'] }));
    renderDetail();
    await screen.findByText(/Maa Durga Logistics/);
    const bar = screen.getByTestId('placement-actions');
    expect(bar.textContent).not.toMatch(/failed|Cancel|Extend/i);
  });

  it('shows Mark failed and Cancel to a holder of placements.fail', async () => {
    asUser(['placements.view', 'placements.fail']);
    mockPlacement(placement({ actions: ['fail', 'cancel'] }));
    renderDetail();
    await screen.findByText(/Maa Durga Logistics/);
    const bar = screen.getByTestId('placement-actions');
    expect(bar.textContent).toMatch(/Mark failed/);
    expect(bar.textContent).toMatch(/Cancel placement/);
  });
});
