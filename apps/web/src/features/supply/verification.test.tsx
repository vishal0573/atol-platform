import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { renderWithProviders } from '@/test/utils';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    request: vi.fn(),
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import VehiclesTab from './VehiclesTab';

const vehicle = (id: string, regNo: string, verifiedAt: string | null) => ({
  id,
  regNo,
  vehicleTypeId: 't1',
  ownerVendorId: 'v1',
  isOwnFleet: false,
  homeBranchId: null,
  currentLocationId: null,
  status: 'AVAILABLE',
  rcExpiry: null,
  isActive: true,
  vehicleType: { id: 't1', category: 'TRUCK', name: '32 ft container' },
  ownerVendor: { id: 'v1', firm: 'Kumar Roadlines', type: 'OWNER' },
  homeBranch: null,
  currentLocation: null,
  availability: null,
  verifiedAt,
  verifiedById: verifiedAt ? 'e1' : null,
});

const as = (permissions: string[]) =>
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions }, status: 'authenticated' });

describe('partner vehicle verification', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    post.mockResolvedValue({ data: {} });
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/vehicles'
            ? {
                data: [
                  vehicle('a', 'MH12AB1111', null),
                  vehicle('b', 'MH12AB2222', '2026-12-05T10:00:00.000Z'),
                ],
                meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
              }
            : { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
      }),
    );
  });

  it('shows the pending chip only on unverified vehicles', async () => {
    as(['vendors.view']);
    renderWithProviders(<VehiclesTab />);
    expect(await screen.findByText('MH12AB1111')).toBeInTheDocument();
    expect(screen.getAllByText('Pending verification')).toHaveLength(1);
  });

  it('offers "Confirm vehicle" only with vendors.manage', async () => {
    as(['vendors.view']);
    const first = renderWithProviders(<VehiclesTab />);
    await screen.findByText('MH12AB1111');
    expect(screen.queryByRole('button', { name: /Confirm vehicle/ })).toBeNull();
    first.unmount();
    as(['vendors.view', 'vendors.manage']);
    renderWithProviders(<VehiclesTab />);
    await screen.findByText('MH12AB1111');
    // one pending vehicle, one confirm button
    expect(screen.getAllByRole('button', { name: /Confirm vehicle/ })).toHaveLength(1);
  });

  it('confirms through POST /vehicles/:id/verify after the dialog and refreshes the list', async () => {
    as(['vendors.view', 'vendors.manage']);
    renderWithProviders(<VehiclesTab />);
    await userEvent.click(await screen.findByRole('button', { name: /Confirm vehicle/ }));
    const dialog = await screen.findByRole('dialog');
    expect(post).not.toHaveBeenCalled();
    const calls = get.mock.calls.length;
    await userEvent.click(within(dialog).getByRole('button', { name: /Confirm vehicle/ }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/vehicles/a/verify', {}, expect.anything()),
    );
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(calls));
  });

  it('the pending filter asks the server for unverified vehicles', async () => {
    as(['vendors.view']);
    renderWithProviders(<VehiclesTab />);
    await screen.findByText('MH12AB2222');
    await userEvent.click(screen.getByRole('combobox', { name: 'Verification' }));
    await userEvent.click(await screen.findByTitle('Pending verification'));
    await waitFor(() =>
      expect(get).toHaveBeenCalledWith(
        '/vehicles',
        expect.objectContaining({ params: expect.objectContaining({ verified: 'false' }) }),
      ),
    );
  });
});
