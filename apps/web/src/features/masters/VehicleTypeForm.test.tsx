import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderWithProviders } from '@/test/utils';
import { VehicleTypeForm } from './VehicleTypeForm';

const request = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { request: (...a: unknown[]) => request(...a), get: vi.fn() },
}));

const similar = () =>
  new AppError({
    status: 409,
    code: 'SIMILAR_EXISTS',
    detail: 'A similar one exists',
    params: { existing: '32 ft SXL', id: 'v0' },
  });

describe('VehicleTypeForm SIMILAR_EXISTS', () => {
  beforeEach(() => request.mockReset());

  const fill = async (onDone: () => void) => {
    renderWithProviders(
      <VehicleTypeForm editing={null} onDone={onDone} setDirty={() => undefined} />,
    );
    await userEvent.click(screen.getByLabelText('Category'));
    await userEvent.click(await screen.findByText('Container'));
    await userEvent.type(screen.getByLabelText('Name'), '32ft SXL');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  };

  it('asks to confirm, then resends with confirmSimilar', async () => {
    request.mockRejectedValueOnce(similar()).mockResolvedValueOnce({ data: { id: 'v1' } });
    const onDone = vi.fn();
    await fill(onDone);
    expect(
      await screen.findByText('"32 ft SXL" already exists. Create this one anyway?'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create anyway' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0]![0].data).not.toHaveProperty('confirmSimilar');
    expect(request.mock.calls[1]![0].data).toMatchObject({
      name: '32ft SXL',
      confirmSimilar: true,
    });
  });

  it('keeps the form open and sends nothing more when the user goes back', async () => {
    request.mockRejectedValueOnce(similar());
    const onDone = vi.fn();
    await fill(onDone);
    await userEvent.click(await screen.findByRole('button', { name: 'Go back and check' }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});
