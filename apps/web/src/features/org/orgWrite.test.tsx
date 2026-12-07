import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import { OrgChangeHost, changeFor } from './orgWrite';
import { ZoneForm } from './StructureForms';

const as = (role: string) =>
  useAuthStore.setState({
    me: {
      id: 'u',
      name: 'U',
      permissions: [],
      roles: [{ code: role, name: role, dataScope: 'COMPANY' }],
    },
    status: 'authenticated',
  });

beforeEach(() => {
  vi.clearAllMocks();
  get.mockResolvedValue({
    data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } },
  });
  post.mockResolvedValue({ data: {} });
});

describe('org writes for MD / Director', () => {
  it('maps the direct routes to change-request operations', () => {
    expect(changeFor('post', '/zones', { code: 'A' })).toEqual({
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_CREATE', body: { code: 'A' } },
    });
    expect(changeFor('put', '/employees/e1/branches', { branches: [] })?.payload).toEqual({
      op: 'EMPLOYEE_BRANCHES',
      id: 'e1',
      body: { branches: [] },
    });
    expect(changeFor('patch', '/levels/l1', { name: 'X' })?.kind).toBe('ORG_LEVELS');
    expect(changeFor('delete', '/holidays/h1', undefined)?.payload).toEqual({
      op: 'HOLIDAY_REMOVE',
      id: 'h1',
      body: {},
    });
    expect(changeFor('post', '/unknown', {})).toBeNull();
  });

  it('an MD sends a request for approval instead of saving', async () => {
    as('MD');
    const onDone = vi.fn();
    renderScreen(
      <>
        <ZoneForm onDone={onDone} onCancel={vi.fn()} />
        <OrgChangeHost />
      </>,
    );
    expect(screen.getByTestId('change-notice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await userEvent.type(screen.getByLabelText('Code'), 'cen');
    await userEvent.type(screen.getByLabelText('Name'), 'Central');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(dialog.querySelector('textarea')!, 'Open the central zone');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for approval' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/change-requests');
    expect(body).toEqual({
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_CREATE', body: { code: 'CEN', name: 'Central' } },
      reason: 'Open the central zone',
    });
    expect(post.mock.calls.some((c) => c[0] === '/zones')).toBe(false);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it('an administrator still saves directly', async () => {
    as('ADMIN');
    renderScreen(<ZoneForm onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByTestId('change-notice')).toBeNull();
    await userEvent.type(screen.getByLabelText('Code'), 'cen');
    await userEvent.type(screen.getByLabelText('Name'), 'Central');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(post.mock.calls[0]?.[0]).toBe('/zones'));
  });
});
