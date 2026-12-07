import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { renderScreen } from '@/test/render';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a) },
  API_BASE_URL: '/api/v1',
}));
vi.mock('@/api/auth', () => ({ login: vi.fn() }));

import LoginPage from './LoginPage';

beforeEach(() => {
  get.mockReset();
  useAuthStore.getState().clear();
});

describe('Call helpdesk on the sign-in screen', () => {
  it('reads the number from the settings and shows it as a call link', async () => {
    get.mockResolvedValue({ data: { phone: '+911234567890' } });
    renderScreen(<LoginPage />, '/login');
    const link = await screen.findByRole('link', { name: /Call helpdesk/ });
    expect(link).toHaveAttribute('href', 'tel:+911234567890');
    expect(get).toHaveBeenCalledWith('/public/helpdesk');
  });

  it('hides the button when no number is set', async () => {
    get.mockResolvedValue({ data: { phone: null } });
    renderScreen(<LoginPage />, '/login');
    await screen.findByRole('button', { name: /sign in/i });
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: /Call helpdesk/ })).not.toBeInTheDocument();
  });

  it('hides the button for a blank number, and when the lookup fails', async () => {
    get.mockResolvedValue({ data: { phone: '   ' } });
    const first = renderScreen(<LoginPage />, '/login');
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('link', { name: /Call helpdesk/ })).not.toBeInTheDocument();
    first.unmount();
    get.mockRejectedValue(new Error('offline'));
    renderScreen(<LoginPage />, '/login');
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('link', { name: /Call helpdesk/ })).not.toBeInTheDocument();
  });
});
