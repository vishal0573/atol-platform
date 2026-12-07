import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
vi.mock('@/features/enquiries/live', () => ({
  useLiveEvents: () => ({ connected: true }),
  useRequirementLive: () => ({ connected: true }),
}));

import TaskDetailPage from './TaskDetailPage';
import TasksPage from './TasksPage';
import { canDo, type Task } from './api';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'BM', permissions },
    status: 'authenticated',
  });

function task(over: Partial<Task>): Task {
  return {
    id: 't1',
    type: 'BRANCH_ACK',
    status: 'OPEN',
    priority: 'URGENT',
    escalationLevel: 2,
    overdue: true,
    ackDueAt: '2026-12-03T12:50:00Z',
    dueAt: '2026-12-03T13:25:00Z',
    acknowledgedAt: null,
    completedAt: null,
    pausedAt: null,
    reassignFlaggedAt: null,
    createdAt: '2026-12-03T12:40:00Z',
    remainingSec: -3600,
    ackRemainingSec: -5000,
    branch: { id: 'b1', name: 'Mumbai', zoneId: 'z1' },
    assignee: { id: 'e1', name: 'Asha Executive' },
    backup: null,
    acknowledgedBy: null,
    requirement: { kind: 'PLACEMENT', id: 'p1', number: 'PLC-1' },
    actions: {
      acknowledge: true,
      pause: true,
      resume: false,
      complete: false,
      reassign: true,
      escalate: false,
    },
    ...over,
  };
}

function mockApi(tasks: Task[]) {
  get.mockImplementation((url: string) => {
    if (url === '/tasks')
      return Promise.resolve({
        data: { data: tasks, meta: { page: 1, pageSize: 25, total: tasks.length, totalPages: 1 } },
      });
    if (url === '/employees')
      return Promise.resolve({
        data: {
          data: [
            { id: 'e1', name: 'Asha Executive', homeBranchId: 'b1' },
            { id: 'e2', name: 'Ravi Executive', homeBranchId: 'b1' },
          ],
          meta: { page: 1, pageSize: 30, total: 2, totalPages: 1 },
        },
      });
    if (url === '/lookups/branches')
      return Promise.resolve({
        data: { data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } },
      });
    return Promise.resolve({ data: { data: [] } });
  });
}

function renderPage(path = '/tasks?scope=team') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      {
        path: '/tasks',
        element: (
          <AntdApp>
            <TasksPage />
          </AntdApp>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['tasks.view', 'tasks.ack', 'tasks.reassign']);
});

describe('canDo', () => {
  it('reads the record the API sends and a plain list', () => {
    expect(canDo({ acknowledge: true, pause: false }, 'acknowledge')).toBe(true);
    expect(canDo({ acknowledge: true, pause: false }, 'pause')).toBe(false);
    expect(canDo(['complete'], 'complete')).toBe(true);
    expect(canDo(undefined, 'complete')).toBe(false);
  });
});

describe('TasksPage flagged for reassignment', () => {
  it('shows a Needs reassignment tag (icon and text) only on flagged tasks', async () => {
    mockApi([
      task({ id: 't1', reassignFlaggedAt: '2026-12-03T10:00:00Z' }),
      task({ id: 't2', reassignFlaggedAt: null }),
    ]);
    renderPage();
    const tags = await screen.findAllByText('Needs reassignment');
    // one tag, in the row of the flagged task (the filter checkbox has its own, longer text)
    expect(tags.filter((n) => n.closest('[data-testid="status-chip"]'))).toHaveLength(1);
    expect(screen.getByText('Needs reassignment only')).toBeInTheDocument();
  });

  it('the notification link ?flagged=true opens the team list and sends the filter to the API', async () => {
    mockApi([task({ reassignFlaggedAt: '2026-12-03T10:00:00Z' })]);
    renderPage('/tasks?flagged=true');
    await screen.findAllByText('Needs reassignment');
    const call = get.mock.calls.find((c) => c[0] === '/tasks');
    expect(call?.[1]?.params).toMatchObject({ flagged: 'true', team: true });
  });

  it('ticking the filter asks the API for flagged tasks only', async () => {
    mockApi([task({})]);
    renderPage();
    await screen.findByText('Asha Executive');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Needs reassignment only' }));
    await waitFor(() => {
      const last = get.mock.calls.filter((c) => c[0] === '/tasks').at(-1);
      expect(last?.[1]?.params).toMatchObject({ flagged: 'true' });
    });
  });
});

describe('TaskDetailPage flagged for reassignment', () => {
  const renderDetail = (flagged: boolean) => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: {
          ...task({ reassignFlaggedAt: flagged ? '2026-12-03T10:00:00Z' : null }),
          escalations: [],
          events: [],
        },
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        {
          path: '/tasks/:id',
          element: (
            <AntdApp>
              <TaskDetailPage />
            </AntdApp>
          ),
        },
      ],
      { initialEntries: ['/tasks/t1'] },
    );
    return render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  };

  it('explains the flag and shows the tag', async () => {
    renderDetail(true);
    expect(await screen.findByText(/The owner of this task left or moved/)).toBeInTheDocument();
    expect(screen.getByText('Needs reassignment')).toBeInTheDocument();
  });

  it('shows nothing extra on an ordinary task', async () => {
    renderDetail(false);
    await screen.findByText('Branch');
    expect(screen.queryByText('Needs reassignment')).not.toBeInTheDocument();
  });
});

describe('TasksPage', () => {
  it('shows team overdue tasks in red with icon and text, and only the actions the server allows', async () => {
    mockApi([
      task({}),
      task({
        id: 't2',
        overdue: false,
        escalationLevel: 0,
        remainingSec: 7200,
        ackRemainingSec: 3000,
        actions: {
          acknowledge: false,
          pause: false,
          resume: false,
          complete: true,
          reassign: false,
          escalate: true,
        },
      }),
    ]);
    const { container } = renderPage();
    await waitFor(() => expect(container.querySelectorAll('.task-row--overdue')).toHaveLength(1));
    // text, not colour alone
    expect(screen.getAllByText(/Overdue/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId('timer-chip').some((c) => c.getAttribute('data-state') === 'overdue'),
    ).toBe(true);
    const groups = screen.getAllByTestId('task-actions');
    expect(
      within(groups[0] as HTMLElement).getByRole('button', { name: /Acknowledge/ }),
    ).toBeInTheDocument();
    expect(
      within(groups[0] as HTMLElement).getByRole('button', { name: /Reassign/ }),
    ).toBeInTheDocument();
    expect(
      within(groups[1] as HTMLElement).queryByRole('button', { name: /Acknowledge/ }),
    ).toBeNull();
    expect(within(groups[1] as HTMLElement).queryByRole('button', { name: /Reassign/ })).toBeNull();
    expect(
      within(groups[1] as HTMLElement).getByRole('button', { name: /Complete/ }),
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      '/tasks',
      expect.objectContaining({ params: expect.objectContaining({ team: true }) }),
    );
  });

  it('reassigns in two clicks: Reassign, then the person', async () => {
    mockApi([task({})]);
    post.mockResolvedValue({ data: {} });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Reassign/ }));
    const dialog = await screen.findByRole('dialog');
    // the current owner is not offered
    expect(await within(dialog).findByText('Ravi Executive')).toBeInTheDocument();
    expect(within(dialog).queryByText('Asha Executive')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: /Give task/ }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [url, body, config] = post.mock.calls[0] as [
      string,
      Record<string, string>,
      { headers: Record<string, string> },
    ];
    expect(url).toBe('/tasks/t1/reassign');
    expect(body.assigneeId).toBe('e2');
    expect((body.reason ?? '').length).toBeGreaterThan(2);
    expect(config.headers['Idempotency-Key']).toBeTruthy();
  });

  it('"Assign to me" gives the task to the signed-in employee in one click', async () => {
    useAuthStore.setState({
      me: { id: 'u', employeeId: 'e9', name: 'BM', permissions: ['tasks.view', 'tasks.reassign'] },
      status: 'authenticated',
    });
    mockApi([task({})]);
    post.mockResolvedValue({ data: {} });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Reassign/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign to me/ }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect((post.mock.calls[0] as [string, Record<string, string>])[1].assigneeId).toBe('e9');
  });

  it('hides the team tab and reassign for someone without tasks.reassign', async () => {
    asUser(['tasks.view', 'tasks.ack']);
    mockApi([task({ actions: { acknowledge: true, reassign: false } })]);
    renderPage('/tasks?scope=team');
    await screen.findByRole('button', { name: /Acknowledge/ });
    expect(screen.queryByText('Team tasks')).toBeNull();
    expect(screen.queryByRole('button', { name: /Reassign/ })).toBeNull();
    // falls back to my tasks
    expect(
      get.mock.calls.some(
        (c) => (c[1] as { params: Record<string, unknown> }).params.mine === true,
      ),
    ).toBe(true);
  });
});
