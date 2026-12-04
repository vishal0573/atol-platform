import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('@/api/axios', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));

import type { NotificationItem } from './api';
import { showPersistentAlert } from './persistent';

const n = {
  id: 'n1',
  requiresAck: true,
  deepLink: '/tasks/9',
  severity: 'CRITICAL',
} as NotificationItem;
const t = ((k: string) =>
  ({
    'notifications.persistent.acknowledge': 'Acknowledge',
    'notifications.persistent.open': 'Open',
    'notifications.persistent.ack_failed': 'fail',
  })[k] ?? k) as never;

describe('showPersistentAlert', () => {
  it('opens a pop-up that never times out and acknowledges through the API', async () => {
    const notification = { open: vi.fn(), destroy: vi.fn() };
    post.mockResolvedValue({});
    showPersistentAlert(
      notification as never,
      n,
      { title: 'T', body: 'B' },
      t,
      new QueryClient(),
      vi.fn(),
    );
    const cfg = notification.open.mock.calls[0]?.[0];
    expect(cfg.duration).toBe(0);
    expect(cfg.key).toBe('critical-n1');
    render(cfg.btn);
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(post).toHaveBeenCalledWith('/me/notifications/n1/ack', {});
    expect(notification.destroy).toHaveBeenCalledWith('critical-n1');
  });

  it('keeps the pop-up when the acknowledge fails', async () => {
    const notification = { open: vi.fn(), destroy: vi.fn() };
    post.mockRejectedValue(new Error('x'));
    showPersistentAlert(notification as never, n, { title: 'T', body: '' }, t, new QueryClient());
    render(notification.open.mock.calls[0]?.[0].btn);
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(notification.destroy).not.toHaveBeenCalled();
  });
});
