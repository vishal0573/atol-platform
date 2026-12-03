import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import type { FleetBoardRow } from './api';
import { StatusForm, statusSchema } from './StatusForm';

const request = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { request: (...a: unknown[]) => request(...a), get: vi.fn() },
}));

const vehicle = {
  id: 'veh1',
  regNo: 'MH04AB1234',
  currentLocation: null,
} as unknown as FleetBoardRow;

describe('own-fleet status form', () => {
  beforeEach(() => request.mockReset());

  it('needs a reason when a vehicle is marked unavailable', async () => {
    renderWithProviders(
      <StatusForm vehicle={vehicle} onDone={() => undefined} setDirty={() => undefined} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save status' }));
    expect(await screen.findByText('This field is required.')).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it('sends the status and reason with an idempotency key', async () => {
    request.mockResolvedValue({ data: { data: [] } });
    const onDone = vi.fn();
    renderWithProviders(
      <StatusForm vehicle={vehicle} onDone={onDone} setDirty={() => undefined} />,
    );
    await userEvent.type(screen.getByLabelText('Reason'), 'Engine service');
    await userEvent.click(screen.getByRole('button', { name: 'Save status' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const call = request.mock.calls[0]![0];
    expect(call.url).toBe('/fleet/own/veh1/status');
    expect(call.data).toMatchObject({ status: 'MAINTENANCE', reason: 'Engine service' });
    expect(call.headers['Idempotency-Key']).toBeTruthy();
  });

  it('checks the date range: both ends, end not before start', () => {
    const base = { status: 'AVAILABLE', reason: '', locationId: '' } as const;
    expect(statusSchema.safeParse({ ...base, range: ['2026-12-10', '2026-12-12'] }).success).toBe(
      true,
    );
    expect(statusSchema.safeParse({ ...base, range: ['2026-12-10', ''] }).success).toBe(false);
    expect(statusSchema.safeParse({ ...base, range: ['2026-12-12', '2026-12-10'] }).success).toBe(
      false,
    );
    expect(statusSchema.safeParse({ ...base, range: ['', ''] }).success).toBe(true);
  });
});
