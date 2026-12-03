import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderWithProviders } from '@/test/utils';
import { PinField, type PinLookup } from './PinField';

// A plain function (not vi.fn) so a rejected mock result is only seen by the code under test.
const calls: unknown[][] = [];
let impl: (url: string) => Promise<unknown> = () => Promise.resolve({ data: null });
const get = {
  mockResolvedValue: (v: unknown) => (impl = () => Promise.resolve(v)),
  mockRejectedWith: (e: unknown) => (impl = () => Promise.reject(e)),
};
vi.mock('@/api/axios', () => ({
  api: {
    get: (url: string) => {
      calls.push([url]);
      return impl(url);
    },
  },
}));

const lookup: PinLookup = {
  pin: '560001',
  city: 'Bengaluru',
  district: 'Bengaluru Urban',
  state: 'Karnataka',
  locationId: 'loc-1',
  lat: null,
  lng: null,
  offices: [],
};

function Harness({ onResolved }: { onResolved: (r: PinLookup) => void }) {
  const [v, setV] = useState('');
  return <PinField id="pin" value={v} onChange={setV} onResolved={onResolved} />;
}

describe('PinField', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('looks up a 6-digit PIN and hands city, district and state to the form', async () => {
    get.mockResolvedValue({ data: lookup });
    const onResolved = vi.fn();
    renderWithProviders(<Harness onResolved={onResolved} />);
    await userEvent.type(screen.getByRole('textbox'), '560001');
    await waitFor(() => expect(onResolved).toHaveBeenCalledWith(lookup));
    expect(calls).toEqual([['/geo/pin/560001']]);
    expect(screen.getByText('Bengaluru, Bengaluru Urban, Karnataka')).toBeInTheDocument();
  });

  it('does not call the API before 6 digits and strips non-digits', async () => {
    renderWithProviders(<Harness onResolved={vi.fn()} />);
    await userEvent.type(screen.getByRole('textbox'), '56a00');
    expect(screen.getByRole('textbox')).toHaveValue('5600');
    expect(calls).toHaveLength(0);
  });

  it('shows a manual-entry hint on 404 PIN_NOT_FOUND and never calls onResolved', async () => {
    get.mockRejectedWith(new AppError({ status: 404, code: 'PIN_NOT_FOUND' }));
    const onResolved = vi.fn();
    renderWithProviders(<Harness onResolved={onResolved} />);
    await userEvent.type(screen.getByRole('textbox'), '999999');
    expect(
      await screen.findByText('PIN not found. Enter the details by hand.'),
    ).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();
  });
});
