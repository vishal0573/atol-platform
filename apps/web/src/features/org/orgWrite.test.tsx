import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as RouterDom from 'react-router-dom';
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

const success = vi.fn();
const navigate = vi.fn();
// jsdom cannot run data-router navigations (AbortSignal mismatch): the test watches the navigate calls instead
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof RouterDom>()),
  useNavigate: () => navigate,
}));
vi.mock('@/app/notify', () => ({
  notify: {
    success: (...a: unknown[]) => success(...a),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

import EmployeePage from './EmployeePage';
import { EmployeeForm } from './EmployeeForm';
import { OrgChangeHost, changeFor } from './orgWrite';
import { ZoneForm } from './StructureForms';
import { RoleForm } from '@/features/access/RoleForm';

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

  it('maps the role, ladder and trend-alert routes (D-95)', () => {
    expect(changeFor('post', '/roles', { code: 'X' })).toEqual({
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_CREATE', body: { code: 'X' } },
    });
    expect(changeFor('patch', '/roles/r1', { isActive: false })?.payload).toEqual({
      op: 'ROLE_UPDATE',
      id: 'r1',
      body: { isActive: false },
    });
    expect(changeFor('delete', '/roles/r1', undefined)?.payload.op).toBe('ROLE_DEACTIVATE');
    expect(changeFor('put', '/users/u1/roles', { roles: [] })?.payload).toEqual({
      op: 'USER_ROLES',
      id: 'u1',
      body: { roles: [] },
    });
    expect(changeFor('put', '/escalation-ladder', { expectedVersion: 1 })).toEqual({
      kind: 'ESCALATION_LADDER',
      payload: { op: 'LADDER_SAVE', body: { expectedVersion: 1 } },
    });
    expect(changeFor('put', '/analytics/trend-alerts/config', {})?.kind).toBe('TREND_ALERTS');
    // the permission and field-group editors have their own kinds and are not routed here
    expect(changeFor('put', '/roles/r1/permissions', {})).toBeNull();
  });

  it('an MD creates a role by sending it for approval', async () => {
    as('MD');
    const onSent = vi.fn();
    const onSaved = vi.fn();
    renderScreen(
      <>
        <RoleForm onSaved={onSaved} onSent={onSent} onCancel={vi.fn()} />
        <OrgChangeHost />
      </>,
    );
    expect(screen.getByTestId('change-notice')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Code'), 'desk');
    await userEvent.type(screen.getByLabelText('Name'), 'Desk');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(dialog.querySelector('textarea')!, 'Role for the new desk');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for approval' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/change-requests');
    expect(body).toMatchObject({
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_CREATE', body: { code: 'DESK', name: 'Desk' } },
      reason: 'Role for the new desk',
    });
    expect(post.mock.calls.some((c) => c[0] === '/roles')).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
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

describe('new employee sent for approval by an MD', () => {
  const emptyPage = { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } };
  beforeEach(() => {
    get.mockImplementation((url: string) => {
      if (url === '/verticals')
        return Promise.resolve({ data: [{ id: 'v1', code: 'OPS', name: 'Operations' }] });
      if (url === '/designations')
        return Promise.resolve({
          data: {
            ...emptyPage,
            data: [
              {
                id: 'd1',
                name: 'Executive',
                levelId: 'l1',
                verticalId: 'v1',
                isActive: true,
                level: { id: 'l1', rank: 5, name: 'L5' },
                vertical: { id: 'v1', code: 'OPS', name: 'Operations' },
              },
            ],
          },
        });
      return Promise.resolve({ data: emptyPage });
    });
  });

  async function fillAndSend() {
    await userEvent.type(screen.getByLabelText('Name'), 'Ravi Kumar');
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByLabelText('Vertical'));
    await userEvent.click(await screen.findByText('Operations'));
    await userEvent.click(screen.getByLabelText('Designation'));
    await userEvent.click(await screen.findByText('Executive (5)'));
    await userEvent.click(screen.getByText('Whole company'));
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(dialog.querySelector('textarea')!, 'Hire for the operations desk');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for approval' }));
  }

  it('posts one change request, never the employee, shows the message and resets the form', async () => {
    as('MD');
    const onSent = vi.fn();
    const onSaved = vi.fn();
    renderScreen(
      <>
        <EmployeeForm onSaved={onSaved} onSent={onSent} onCancel={vi.fn()} />
        <OrgChangeHost />
      </>,
    );
    await fillAndSend();
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(post).toHaveBeenCalledTimes(1);
    const [url, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/change-requests');
    expect(body).toMatchObject({
      kind: 'EMPLOYEES',
      payload: { op: 'EMPLOYEE_CREATE', body: { name: 'Ravi Kumar', mobile: '9876543210' } },
      reason: 'Hire for the operations desk',
    });
    expect(post.mock.calls.some((c) => c[0] === '/employees')).toBe(false);
    expect(success).toHaveBeenCalledWith('Sent for approval. You will be told when it is decided.');
    expect(success).not.toHaveBeenCalledWith('Saved.');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Mobile number')).toHaveValue('');
  });

  it('the new-employee page returns to the employees list', async () => {
    as('MD');
    useAuthStore.setState({
      me: {
        id: 'u',
        name: 'U',
        permissions: ['employees.manage', 'org.view'],
        roles: [{ code: 'MD', name: 'MD', dataScope: 'COMPANY' }],
      },
      status: 'authenticated',
    });
    renderScreen(<EmployeePage />, '/admin/employees/new');
    await fillAndSend();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/employees'));
    expect(navigate).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/admin\/employees\/.+/),
      expect.anything(),
    );
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/change-requests']);
  });
});
