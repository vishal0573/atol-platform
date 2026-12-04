import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { useAuthStore } from '@/stores/authStore';

const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
const copyText = vi.fn();
vi.mock('@/lib/blob', () => ({ copyText: (...a: unknown[]) => copyText(...a) }));

import { RequestFeedbackButton } from './RequestFeedbackButton';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });
const ui = (status = 'COMPLETED') => (
  <RequestFeedbackButton placementId="p1" placementNumber="PL-9" status={status} />
);

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['placements.confirm']);
});

describe('RequestFeedbackButton', () => {
  it('is hidden without placements.confirm', () => {
    asUser(['placements.view']);
    renderWithProviders(ui());
    expect(screen.queryByRole('button', { name: /request client feedback/i })).toBeNull();
  });

  it('is hidden unless the placement is COMPLETED', () => {
    renderWithProviders(ui('VENDOR_SELECTED'));
    expect(screen.queryByRole('button', { name: /request client feedback/i })).toBeNull();
  });

  it('confirms, sends one idempotent request and shows the full link with expiry, copy and WhatsApp', async () => {
    post.mockResolvedValue({
      data: {
        requestId: 'r1',
        token: 'tok',
        path: '/feedback/tok',
        expiresAt: '2026-12-20T10:00:00Z',
      },
    });
    copyText.mockResolvedValue(true);
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: /request client feedback/i }));
    expect(screen.getByText(/replaces any earlier link/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /create link/i }));
    const link = `${window.location.origin}/feedback/tok`;
    await waitFor(() => expect(screen.getAllByDisplayValue(link).length).toBeGreaterThan(0));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]?.[0]).toBe('/placements/p1/feedback-request');
    expect(
      (post.mock.calls[0]?.[2] as { headers: Record<string, string> }).headers['Idempotency-Key'],
    ).toBeTruthy();
    expect(screen.getByText(/expires on/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy link/i }));
    expect(copyText).toHaveBeenCalledWith(link);
    const wa = screen.getByRole('link', { name: /share on whatsapp/i });
    expect(wa.getAttribute('href')).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(wa.getAttribute('href') ?? '')).toContain(link);
  });

  it('shows an error and lets the user try again', async () => {
    post.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: /request client feedback/i }));
    await user.click(screen.getByRole('button', { name: /create link/i }));
    expect(await screen.findByText(/could not create the feedback link/i)).toBeInTheDocument();
    post.mockResolvedValue({
      data: {
        requestId: 'r',
        token: 't2',
        path: '/feedback/t2',
        expiresAt: '2026-12-20T10:00:00Z',
      },
    });
    await user.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() =>
      expect(screen.getAllByDisplayValue(/\/feedback\/t2$/).length).toBeGreaterThan(0),
    );
  });
});
