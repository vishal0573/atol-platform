import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen } from '@/test/render';

const get = vi.fn();
const patch = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    patch: (...a: unknown[]) => patch(...a),
    post: (...a: unknown[]) => post(...a),
  },
}));

import FeatureFlagsPage from './FeatureFlagsPage';
import ScopeRequestsPage from './ScopeRequestsPage';

const flag = (over: Record<string, unknown>) => ({
  id: 'ownFleetFirst',
  settingKey: 'matching.ownFleetFirst',
  phase: 1,
  story: 'M05',
  enabled: true,
  default: true,
  overridden: false,
  locked: false,
  ...over,
});

describe('FeatureFlagsPage', () => {
  beforeEach(() => {
    get.mockReset();
    patch.mockReset();
  });

  it('shows a Phase 2 flag greyed with its phase label and a disabled switch', async () => {
    get.mockResolvedValue({
      data: { data: [flag({}), flag({ id: 'aiAsk', phase: 2, locked: true, enabled: false })] },
    });
    renderScreen(<FeatureFlagsPage />);
    const locked = await screen.findByTestId('flag-switch-aiAsk');
    expect(locked).toBeDisabled();
    expect(screen.getByTestId('flag-phase-aiAsk')).toHaveTextContent('Phase 2');
    expect(screen.getByTestId('flag-switch-ownFleetFirst')).toBeEnabled();
  });

  it('points marketing levels to the organisation levels screen instead of a switch', async () => {
    get.mockResolvedValue({ data: { data: [flag({})] } });
    renderScreen(<FeatureFlagsPage />);
    const link = await screen.findByRole('link', { name: 'Open organisation levels' });
    expect(link).toHaveAttribute('href', '/admin/levels');
  });

  it('switches a flag through the API', async () => {
    get.mockResolvedValue({ data: { data: [flag({})] } });
    patch.mockResolvedValue({ data: flag({ enabled: false }) });
    renderScreen(<FeatureFlagsPage />);
    await userEvent.click(await screen.findByTestId('flag-switch-ownFleetFirst'));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/feature-flags/ownFleetFirst', { enabled: false }),
    );
  });

  it('shows an error with retry', async () => {
    get.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ data: { data: [flag({})] } });
    renderScreen(<FeatureFlagsPage />);
    const retry = await screen.findByRole('button', { name: /try again/i });
    await userEvent.click(retry);
    expect(await screen.findByTestId('flag-switch-ownFleetFirst')).toBeInTheDocument();
  });
});

describe('ScopeRequestsPage', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('shows the empty state with the way to raise one', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 } },
    });
    renderScreen(<ScopeRequestsPage />);
    expect(await screen.findByText('No requests for new scope')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Raise a request for new scope/ })).toBeEnabled();
  });

  it('lists requests and sends one request on a double click of submit', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          {
            id: 'r1',
            number: 1,
            title: 'Customer portal',
            description: 'Clients want to see enquiries',
            status: 'OPEN',
            requesterName: 'Asha',
            createdAt: '2026-12-07T05:00:00Z',
            closedAt: null,
            closeNote: null,
          },
        ],
        meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
      },
    });
    let release: () => void = () => undefined;
    post.mockImplementation(() => new Promise((r) => (release = () => r({ data: {} }))));
    renderScreen(<ScopeRequestsPage />);
    expect(await screen.findByText('Customer portal')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Raise a request for new scope/ }));
    await userEvent.type(await screen.findByLabelText('Short title'), 'Driver app');
    await userEvent.type(
      screen.getByLabelText('What is needed and why'),
      'Drivers want live status',
    );
    const submit = screen.getByRole('button', { name: 'Submit' });
    await userEvent.dblClick(submit);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    release();
  });
});
