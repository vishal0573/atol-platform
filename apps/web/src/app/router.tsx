import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { RequireAuth, RequirePermission } from './guards';
import { MENU_ENTRIES } from './menu';
import { ComingSoonPage, NotFoundPage } from '@/pages/SimplePages';
import { ErrorState } from '@/components/ErrorState';
import { PageSkeleton } from '@/components/PageSkeleton';
import { accessRoutes } from '@/features/access/routes';
import { mastersRoutes } from '@/features/masters/routes';
import { orgRoutes } from '@/features/org/routes';
import { sessionsRoutes } from '@/features/sessions/routes';

// Lazy route modules: each feature becomes its own chunk (doc 10 s2).
const lazyDefault =
  (load: () => Promise<{ default: React.ComponentType }>): RouteObject['lazy'] =>
  async () => ({ Component: (await load()).default });

const placeholderRoutes: RouteObject[] = MENU_ENTRIES.filter(
  (m) => m.path !== '/' && m.key !== 'admin',
).map((m) => ({
  path: m.path.slice(1),
  element: m.perm ? (
    <RequirePermission perm={m.perm}>
      <ComingSoonPage titleKey={m.labelKey} />
    </RequirePermission>
  ) : (
    <ComingSoonPage titleKey={m.labelKey} />
  ),
}));

export const routes: RouteObject[] = [
  { path: '/login', lazy: lazyDefault(() => import('@/features/auth/LoginPage')) },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    errorElement: <ErrorState onRetry={() => window.location.reload()} />,
    hydrateFallbackElement: <PageSkeleton variant="dashboard" />,
    children: [
      { index: true, lazy: lazyDefault(() => import('@/pages/DashboardPage')) },
      ...placeholderRoutes,
      { path: 'admin', lazy: lazyDefault(() => import('./AdminHome')) },
      ...orgRoutes,
      ...accessRoutes,
      ...sessionsRoutes,
      ...mastersRoutes,
      ...(import.meta.env.DEV
        ? [{ path: 'dev/ui', lazy: lazyDefault(() => import('@/features/dev/UiShowcase')) }]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
