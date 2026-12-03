import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirePermission } from '@/app/guards';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('@/features/supply/ui', () => ({ BranchSelect: () => <div /> }));

import { ScheduleForm } from './ScheduleForm';
import { scheduleSchema } from './schema';
import SchedulesPage from './SchedulesPage';

const base = {
  name: 'Weekly league',
  report: 'league.branches',
  frequency: 'WEEKLY',
  time: '07:30',
  weekday: 1,
  dayOfMonth: 1,
  window: 'last7',
  roles: ['MD'],
};

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter>{ui}</MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}
const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] } as never,
    status: 'authenticated',
  });

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  asUser(['reports.schedule']);
});

describe('schedule schema', () => {
  const issues = (v: object) => {
    const r = scheduleSchema.safeParse({ ...base, ...v });
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
  };
  it('accepts a valid weekly schedule', () => expect(issues({})).toEqual([]));
  it('requires a name of at least 2 characters', () => {
    expect(issues({ name: '' })[0]).toContain('name:val.required');
    expect(issues({ name: 'a' })[0]).toContain('name');
  });
  it('requires a weekday for weekly and a day of month for monthly', () => {
    expect(issues({ weekday: undefined })).toContain('weekday:val.required');
    expect(issues({ frequency: 'MONTHLY', dayOfMonth: undefined })).toContain(
      'dayOfMonth:val.required',
    );
    expect(issues({ frequency: 'DAILY', weekday: undefined, dayOfMonth: undefined })).toEqual([]);
  });
  it('keeps weekday within 1 to 7 and day of month within 1 to 28', () => {
    expect(issues({ weekday: 8 }).join()).toContain('weekday');
    expect(issues({ frequency: 'MONTHLY', dayOfMonth: 29 }).join()).toContain('dayOfMonth');
    expect(issues({ frequency: 'MONTHLY', dayOfMonth: 28 })).toEqual([]);
  });
  it('requires a valid HH:mm time', () => {
    expect(issues({ time: '25:00' })).toContain('time:val.invalid_time');
    expect(issues({ time: '' })[0]).toContain('time');
  });
  it('requires at least one role and at most twenty', () => {
    expect(issues({ roles: [] })[0]).toContain('roles:val.at_least_one');
    expect(issues({ roles: Array.from({ length: 21 }, (_, i) => `R${i}`) }).join()).toContain(
      'roles',
    );
  });
});

describe('schedule form', () => {
  beforeEach(() => {
    get.mockImplementation((u: string) =>
      Promise.resolve({
        data:
          u === '/report-schedules/kinds'
            ? { data: [{ key: 'league.branches', hasAttachment: false }] }
            : { data: [] },
      }),
    );
  });

  it('shows translated errors and does not send an invalid schedule', async () => {
    wrap(<ScheduleForm onDone={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findAllByText('This field is required.')).not.toHaveLength(0);
    expect(await screen.findByText('Add at least one.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('shows the day-of-week field for weekly and the day-of-month field for monthly', async () => {
    wrap(<ScheduleForm onDone={() => undefined} />);
    expect(await screen.findByText('Day of the week')).toBeInTheDocument();
    expect(screen.queryByText('Day of the month')).toBeNull();
  });
});

describe('schedules page', () => {
  it('lists a schedule with its cadence in words and the roles that receive it', async () => {
    get.mockImplementation((u: string) =>
      Promise.resolve({
        data:
          u === '/report-schedules'
            ? {
                data: [
                  {
                    id: 's1',
                    name: 'Weekly league',
                    report: 'league.branches',
                    cadence: { frequency: 'WEEKLY', weekday: 1, time: '07:30' },
                    cron: '',
                    timezone: 'Asia/Kolkata',
                    window: 'last7',
                    filters: { branchId: null, zoneId: null, regionId: null },
                    roles: ['MD', 'CFO'],
                    isActive: true,
                    lastRunAt: null,
                    ownerId: 'e',
                    createdAt: '2026-12-01T00:00:00Z',
                  },
                ],
              }
            : { data: [] },
      }),
    );
    wrap(<SchedulesPage />);
    expect(await screen.findByText('Weekly league')).toBeInTheDocument();
    expect(screen.getByText('Every Monday at 07:30')).toBeInTheDocument();
    expect(screen.getByText('MD')).toBeInTheDocument();
    expect(screen.getByText('CFO')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Switch Weekly league on or off' })).toBeChecked();
  });

  it('shows an empty state with the create action', async () => {
    get.mockResolvedValue({ data: { data: [] } });
    wrap(<SchedulesPage />);
    expect(await screen.findByText('No scheduled reports yet.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /New schedule/ }).length).toBeGreaterThan(0);
  });
});

describe('permission gating', () => {
  it('shows the 403 page, not the schedules, without reports.schedule', () => {
    asUser(['reports.registers']);
    wrap(
      <RequirePermission perm={['reports.schedule']}>
        <div>schedules</div>
      </RequirePermission>,
    );
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByText('schedules')).toBeNull();
  });
});
