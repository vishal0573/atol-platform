import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '@/i18n';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import { GuidedTour } from './GuidedTour';
import { DEFAULT_SCREEN_KEY, HELP_VIDEO_KEYS, screenKeyFor } from './api';

const tour = (show: boolean) => ({
  data: {
    tour: {
      code: 'tour.web.v1',
      version: 1,
      seen: !show,
      status: null,
      show,
      helpdeskPhone: null,
      steps: [
        { n: 1, screen: 'A', text: 'Your area at a glance.' },
        { n: 2, screen: 'B', text: 'Approvals in one tap.' },
      ],
    },
  },
});

function renderTour() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <AntdApp>
          <GuidedTour />
        </AntdApp>
      ),
    },
  ]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions: [] }, status: 'authenticated' });
  post.mockResolvedValue({ data: {} });
});

describe('guided tour', () => {
  it('opens on first login, steps through and records DONE once', async () => {
    get.mockResolvedValue(tour(true));
    renderTour();
    expect(await screen.findByText('Your area at a glance.')).toBeInTheDocument();
    expect(get.mock.calls[0]![1]).toEqual({ params: { app: 'web', lang: 'en' } });
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Approvals in one tap.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0]![0]).toBe('/help/tour/tour.web.v1/finish');
    expect(post.mock.calls[0]![1]).toEqual({ status: 'DONE' });
    await waitFor(() => expect(screen.queryByText('Approvals in one tap.')).toBeNull());
  });

  it('can be skipped at any step and records SKIPPED', async () => {
    get.mockResolvedValue(tour(true));
    renderTour();
    await screen.findByText('Your area at a glance.');
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toEqual({ status: 'SKIPPED' });
    await waitFor(() => expect(screen.queryByText('Your area at a glance.')).toBeNull());
  });

  it('does not show again once the server says it was seen', async () => {
    get.mockResolvedValue(tour(false));
    renderTour();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByText('Your area at a glance.')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('guided tour language', () => {
  it('asks for the web tour in the current UI language', async () => {
    await setLanguage('hi');
    get.mockResolvedValue(tour(false));
    renderTour();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0]![1]).toEqual({ params: { app: 'web', lang: 'hi' } });
    await setLanguage('en');
  });
});

describe('screen help key', () => {
  const seedKeys = () => {
    const seed = readFileSync(resolve(process.cwd(), '../api/prisma/seed-s6.ts'), 'utf8');
    return [...seed.matchAll(/screenKey: '(V-[A-Z]-[0-9]+)'/g)].map((m) => m[1]);
  };
  const MAIN_ROUTES = [
    '/',
    '/enquiries',
    '/enquiries/new',
    '/enquiries/abc',
    '/placements',
    '/placements/abc',
    '/brokers',
    '/brokers/vendors/abc',
    '/whatsapp',
    '/email',
    '/rates',
    '/work',
    '/tasks',
    '/tasks/abc',
    '/follow-ups',
    '/escalations',
    '/approvals',
    '/login',
    '/forgot-password',
    '/change-password',
    '/enquiries/abc/attachments',
    '/admin/settings',
    '/admin/settings/escalation-ladder',
    '/admin/feature-flags',
    '/admin/scope-requests',
    '/quotes/import',
    '/reports/registers/enquiries',
    '/reports/funnels',
    '/reports/sla',
    '/reports/whatsapp-response',
    '/reports/app-adoption',
    '/reports/schedules',
    '/dashboards/md',
    '/briefing',
    '/blacklist',
    '/documents',
    '/announcements',
    '/notifications',
    '/help',
    '/admin',
    '/admin/user-access',
    '/admin/roles',
    '/admin/audit',
    '/something/else',
  ];

  it('maps the new main routes to scripted videos', () => {
    expect(screenKeyFor('/enquiries')).toBe('V-T-03');
    expect(screenKeyFor('/placements')).toBe('V-T-06');
    expect(screenKeyFor('/work')).toBe('V-T-01');
    expect(screenKeyFor('/admin/user-access/42')).toBe('V-W-03');
    expect(screenKeyFor('/')).toBe('V-M-03');
    expect(screenKeyFor('/approvals')).toBe('V-M-01');
    expect(screenKeyFor('/reports/sla')).toBe('V-M-01');
    expect(screenKeyFor('/reports/whatsapp-response')).toBe('V-M-03');
    expect(screenKeyFor('/reports/app-adoption')).toBe('V-M-03');
    expect(screenKeyFor('/forgot-password')).toBe('V-P-01');
    expect(screenKeyFor('/admin/settings/escalation-ladder')).toBe('V-W-03');
    expect(screenKeyFor('/enquiries/abc')).toBe('V-T-03');
    expect(screenKeyFor('/enquiriesX')).toBe(DEFAULT_SCREEN_KEY);
  });

  it('every main route resolves to a key that exists in the catalogue and the seed', () => {
    const inSeed = new Set(seedKeys());
    for (const route of MAIN_ROUTES) {
      const key = screenKeyFor(route);
      expect(HELP_VIDEO_KEYS as readonly string[], route).toContain(key);
      expect(inSeed.has(key), `${route} -> ${key} missing from seed-s6`).toBe(true);
    }
  });

  it('the seed and the key list agree', () => {
    expect(new Set(seedKeys())).toEqual(new Set(HELP_VIDEO_KEYS));
  });
});
