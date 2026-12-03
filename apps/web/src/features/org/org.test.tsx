import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const patch = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    patch: (...a: unknown[]) => patch(...a),
    post: (...a: unknown[]) => post(...a),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import EmployeesPage from './EmployeesPage';
import { ZoneForm } from './StructureForms';

const emptyPage = { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } };

beforeEach(() => {
  vi.clearAllMocks();
  get.mockImplementation((url: string) =>
    Promise.resolve({ data: url === '/verticals' ? [] : emptyPage }),
  );
});

describe('ZoneForm', () => {
  it('validates required fields in English and does not call the API', async () => {
    renderScreen(<ZoneForm onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('This field is required.')).length).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
  });

  it('sends an Idempotency-Key and the uppercase code on create', async () => {
    post.mockResolvedValue({ data: {} });
    const onDone = vi.fn();
    renderScreen(<ZoneForm onDone={onDone} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Code'), 'cen');
    await userEvent.type(screen.getByLabelText('Name'), 'Central');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, body, config] = post.mock.calls[0] as [
      string,
      { code: string },
      { headers: Record<string, string> },
    ];
    expect(url).toBe('/zones');
    expect(body.code).toBe('CEN');
    expect(config.headers['Idempotency-Key']).toMatch(/[0-9a-f-]{36}/);
  });

  it('maps a 409 DUPLICATE field error under the field in the selected language', async () => {
    post.mockRejectedValue(
      new AppError({
        status: 409,
        code: 'DUPLICATE',
        fieldErrors: [{ field: 'code', code: 'UNIQUE', message: 'x' }],
      }),
    );
    renderScreen(<ZoneForm onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Code'), 'EAST');
    await userEvent.type(screen.getByLabelText('Name'), 'East');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This value is already used.')).toBeInTheDocument();
  });
});

describe('EmployeesPage permissions', () => {
  const asUser = (permissions: string[]) =>
    useAuthStore.setState({ me: { id: 'u', name: 'U', permissions }, status: 'authenticated' });

  it('hides "Add employee" without employees.manage', async () => {
    asUser(['org.view']);
    renderScreen(<EmployeesPage />);
    expect(
      await screen.findByText('No employees yet. Add the first employee.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add employee/ })).not.toBeInTheDocument();
  });

  it('shows "Add employee" with employees.manage', async () => {
    asUser(['org.view', 'employees.manage']);
    renderScreen(<EmployeesPage />);
    const empty = await screen.findByText('No employees yet. Add the first employee.');
    expect(empty).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Add employee/ }).length).toBeGreaterThan(0);
  });

  it('shows an error state with retry when the list fails', async () => {
    asUser(['org.view']);
    get.mockImplementation((url: string) =>
      url === '/employees'
        ? Promise.reject(new AppError({ status: 500, code: 'INTERNAL_ERROR' }))
        : Promise.resolve({ data: url === '/verticals' ? [] : emptyPage }),
    );
    renderScreen(<EmployeesPage />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(
      within(document.body).getByText('Could not load. Please try again.'),
    ).toBeInTheDocument();
    get.mockImplementation((url: string) =>
      Promise.resolve({ data: url === '/verticals' ? [] : emptyPage }),
    );
    await userEvent.click(retry);
    await screen.findByText('No employees yet. Add the first employee.');
  });
});
