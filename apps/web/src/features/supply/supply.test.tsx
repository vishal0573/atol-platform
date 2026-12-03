import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderWithProviders } from '@/test/utils';
import { RoutesPanel } from './RoutesPanel';
import { VendorCreateForm } from './VendorForm';

const request = vi.fn();
const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { request: (...a: unknown[]) => request(...a), get: (...a: unknown[]) => get(...a) },
}));

const empty = { data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } } };

describe('VendorCreateForm', () => {
  beforeEach(() => {
    request.mockReset();
    get.mockReset();
    get.mockResolvedValue(empty);
  });

  const fill = async (mobile: string) => {
    await userEvent.click(screen.getByLabelText('Vendor type'));
    await userEvent.click(await screen.findByText('Broker-cum-owner'));
    await userEvent.type(screen.getByLabelText('Firm name'), 'Kaveri Lorry Service');
    await userEvent.type(screen.getByLabelText('Contact name'), 'Murugan');
    await userEvent.type(screen.getByLabelText('Mobile number'), mobile);
    await userEvent.click(screen.getByRole('checkbox', { name: /agreed to receive WhatsApp/ }));
  };

  it('shows the firm that already owns the mobile number under the field', async () => {
    request.mockRejectedValueOnce(
      new AppError({
        status: 409,
        code: 'DUPLICATE',
        fieldErrors: [
          {
            field: 'contacts[0].mobile',
            code: 'MOBILE_TAKEN_BY',
            message: 'x',
            params: { firm: 'Balaji Cargo Movers' },
          },
        ],
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(<VendorCreateForm onDone={onDone} setDirty={() => undefined} />);
    await fill('9920100005');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('This mobile number already belongs to Balaji Cargo Movers.'),
    ).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    // consent and the 10-digit national number are sent, with an idempotency key
    const call = request.mock.calls[0]![0];
    expect(call.data.contacts[0]).toMatchObject({
      mobile: '9920100005',
      consent: true,
      isPrimary: true,
    });
    expect(call.headers['Idempotency-Key']).toBeTruthy();
  });

  it('validates on the client before sending', async () => {
    renderWithProviders(<VendorCreateForm onDone={() => undefined} setDirty={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Please choose one.')).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });
});

describe('RoutesPanel', () => {
  beforeEach(() => {
    request.mockReset();
    get.mockReset();
  });

  it('saves the whole mapping in one PUT, without the removed row', async () => {
    const row = (id: string, o: string, d: string) => ({
      id,
      routeId: `r-${id}`,
      originRegionId: null,
      destRegionId: null,
      vehicleTypeIds: [],
      approvedBranchId: null,
      isPreferred: false,
      route: { id: `r-${id}`, origin: { id: 'o', name: o }, destination: { id: 'd', name: d } },
      originRegion: null,
      destRegion: null,
    });
    get.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/routes') && url.startsWith('/vendors')
          ? { data: { data: [row('1', 'Mumbai', 'Delhi'), row('2', 'Delhi', 'Mumbai')] } }
          : empty,
      ),
    );
    request.mockResolvedValue({ data: { data: [] } });
    renderWithProviders(<RoutesPanel vendorId="v1" canManage />);
    expect(await screen.findByText('Mumbai → Delhi')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Delhi → Mumbai' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save routes' }));
    await waitFor(() => expect(request).toHaveBeenCalled());
    const call = request.mock.calls[0]![0];
    expect(call.method).toBe('put');
    expect(call.url).toBe('/vendors/v1/routes');
    expect(call.data.routes).toHaveLength(1);
    expect(call.data.routes[0]).toMatchObject({ routeId: 'r-1', withReturn: false });
    expect(within(screen.getByTestId('route-row')).getByText('Mumbai → Delhi')).toBeInTheDocument();
  });
});
