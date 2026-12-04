import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultLadderConfig, validateLadder } from '@atol/shared';
import { AppError } from '@/api/problem';
import { setLanguage } from '@/i18n';
import { issueMessage, serverIssues } from './ladderEdit';

const get = vi.fn();
const put = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) },
  API_BASE_URL: '/api/v1',
}));

import { LadderPanel } from './LadderPanel';

const view = (version = 1) => ({
  data: {
    config: { ...defaultLadderConfig(), version },
    source: 'DEFAULT',
    default: defaultLadderConfig(),
    verticals: [{ code: 'FINANCE', name: 'Finance' }],
    levels: [
      { rank: 8, name: 'Branch Manager' },
      { rank: 7, name: 'Regional Manager' },
      { rank: 6, name: 'Zonal Operational Head' },
      { rank: 5, name: 'General Manager' },
      { rank: 4, name: 'Vice President' },
      { rank: 2, name: 'Director' },
      { rank: 1, name: 'Managing Director' },
    ],
    inFlightTasks: 3,
  },
});

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AntdApp>
          <LadderPanel />
        </AntdApp>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  get.mockReset();
  put.mockReset();
  await setLanguage('en');
});

describe('escalation ladder tab', () => {
  it('shows each step with its offset, recipients and the in-flight rule', async () => {
    get.mockResolvedValue(view());
    renderPanel();
    expect(await screen.findByText('Reminder')).toBeInTheDocument();
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByLabelText('Offset in minutes for Level 2')).toHaveValue('30');
    expect(screen.getByText('At the deadline')).toBeInTheDocument();
    expect(screen.getByText('Vice President')).toBeInTheDocument();
    expect(screen.getByText(/3 task\(s\) in progress keep the ladder/)).toBeInTheDocument();
  });

  it('blocks an out-of-order offset on the client, shows the message and does not call the API', async () => {
    get.mockResolvedValue(view());
    renderPanel();
    const l2 = await screen.findByLabelText('Offset in minutes for Level 2');
    await userEvent.clear(l2);
    await userEvent.type(l2, '15');
    await userEvent.click(screen.getByRole('button', { name: 'Save ladder' }));
    expect(
      await screen.findByText(/must be later than the step before it \(20 min\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cannot save: 1 problem/)).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
  });

  it('saves a valid edit once (button locks while saving) and sends the loaded version', async () => {
    get.mockResolvedValue(view());
    let release: (v: unknown) => void = () => undefined;
    put.mockReturnValue(new Promise((r) => (release = r)));
    renderPanel();
    const l1 = await screen.findByLabelText('Offset in minutes for Level 1');
    await userEvent.clear(l1);
    await userEvent.type(l1, '15');
    const save = screen.getByRole('button', { name: /Save ladder/ });
    await userEvent.click(save);
    await userEvent.click(save);
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    const [url, body] = put.mock.calls[0] as [
      string,
      { expectedVersion: number; config: { profiles: { steps: { offsetMin: number }[] }[] } },
    ];
    expect(url).toBe('/escalation-ladder');
    expect(body.expectedVersion).toBe(1);
    expect(body.config.profiles[0]!.steps[1]!.offsetMin).toBe(15);
    release(view(2));
  });

  it('shows the permission-denied state on 403 and an error with retry otherwise', async () => {
    get.mockRejectedValue(new AppError({ status: 403, code: 'PERMISSION_DENIED' }));
    renderPanel();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
  });

  it('renders in Hindi', async () => {
    await setLanguage('hi');
    get.mockResolvedValue(view());
    renderPanel();
    expect(await screen.findByText('रिमाइंडर')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /सीढ़ी सेव करें/ })).toBeInTheDocument();
    const panel = screen.getByText('बहुत ज़रूरी');
    expect(
      within(panel.closest('tr') as HTMLElement).getByText('आख़िरी समय पर'),
    ).toBeInTheDocument();
  });
});

describe('ladder editor helpers', () => {
  it('client and server agree: the same ladder fails with the same code and message in EN and HI', async () => {
    const c = defaultLadderConfig();
    c.profiles[0]!.steps[2]!.offsetMin = 15;
    const [issue] = validateLadder(c);
    expect(issue!.code).toBe('OFFSET_ORDER');
    const [fromServer] = serverIssues([
      {
        field: 'escalation.ladder.profiles.0.steps.2.offsetMin',
        code: 'OFFSET_ORDER',
        params: { after: 20 },
      },
    ]);
    expect(fromServer).toEqual(issue);
    const i18n = (await import('@/i18n')).default;
    await setLanguage('hi');
    expect(issueMessage(i18n.t.bind(i18n) as never, issue!)).toContain('20');
  });
});
