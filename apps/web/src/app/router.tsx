import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { RequireAuth, RequirePermission } from './guards';
import { MENU_ENTRIES } from './menu';
import { ComingSoonPage, NotFoundPage } from '@/pages/SimplePages';
import { ErrorState } from '@/components/ErrorState';
import { PageSkeleton } from '@/components/PageSkeleton';
import { accessRoutes } from '@/features/access/routes';
import { accountDeletionRoutes } from '@/features/accountDeletion/routes';
import { auditRoutes } from '@/features/audit/routes';
import { flagRoutes } from '@/features/flags/routes';
import { legacyRoutes } from '@/features/legacy/routes';
import { dashboardRoutes } from '@/features/dashboards/routes';
import { finderRoutes } from '@/features/finder/routes';
import { registerRoutes } from '@/features/registers/routes';
import { enquiryRoutes } from '@/features/enquiries/routes';
import { fleetRoutes } from '@/features/fleet/routes';
import { mastersRoutes } from '@/features/masters/routes';
import { orgRoutes } from '@/features/org/routes';
import { approvalRoutes } from '@/features/approvals/routes';
import { blacklistRoutes } from '@/features/blacklist/routes';
import { placementRoutes } from '@/features/placements/routes';
import { quoteRoutes } from '@/features/quotes/routes';
import { rateRoutes } from '@/features/rates/routes';
import { sessionsRoutes } from '@/features/sessions/routes';
import { notificationRoutes } from '@/features/notifications/routes';
import { supplyRoutes } from '@/features/supply/routes';
import { taskRoutes } from '@/features/tasks/routes';
import { whatsappRoutes } from '@/features/whatsapp/routes';
import { aiRoutes } from '@/features/ai/routes';
import { emailRoutes } from '@/features/email/routes';

import { scorecardRoutes } from '@/features/scorecards/routes';
import { analysisRoutes } from '@/features/analysis/routes';
import { drilldownRoutes } from '@/features/drilldown/routes';
import { scheduleRoutes } from '@/features/schedules/routes';
import { slaRoutes } from '@/features/sla/routes';
import { waRespRoutes } from '@/features/waresp/routes';
import { adoptionRoutes } from '@/features/adoption/routes';
import { announcementRoutes } from '@/features/announcements/routes';
import { helpRoutes } from '@/features/help/routes';
import { documentRoutes } from '@/features/documents/routes';
import { followUpRoutes } from '@/features/followups/routes';
import { mapRoutes } from '@/features/maps/routes';
import { rateDraftRoutes } from '@/features/ratedrafts/routes';
import { feedbackRoutes } from '@/features/feedback/routes';
import { publicRoutes } from '@/features/public/routes';

// Lazy route modules: each feature becomes its own chunk (doc 10 s2).
const lazyDefault =
  (load: () => Promise<{ default: React.ComponentType }>): RouteObject['lazy'] =>
  async () => ({ Component: (await load()).default });

const placeholderRoutes: RouteObject[] = MENU_ENTRIES.filter(
  (m) =>
    m.path !== '/' &&
    m.key !== 'admin' &&
    m.key !== 'brokers' &&
    m.key !== 'enquiries' &&
    m.key !== 'placements' &&
    m.key !== 'rates' &&
    m.key !== 'escalations' &&
    m.key !== 'communication' &&
    m.key !== 'reports',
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
  ...publicRoutes,
  { path: '/login', lazy: lazyDefault(() => import('@/features/auth/LoginPage')) },
  {
    path: '/forgot-password',
    lazy: lazyDefault(() => import('@/features/auth/ForgotPasswordPage')),
  },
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
      { index: true, lazy: lazyDefault(() => import('@/features/dashboards/DashboardPage')) },
      ...placeholderRoutes,
      ...enquiryRoutes,
      ...dashboardRoutes,
      ...registerRoutes,
      ...scorecardRoutes,
      ...analysisRoutes,
      ...drilldownRoutes,
      ...scheduleRoutes,
      ...slaRoutes,
      ...waRespRoutes,
      ...adoptionRoutes,
      ...finderRoutes,
      ...placementRoutes,
      ...quoteRoutes,
      ...rateRoutes,
      ...approvalRoutes,
      ...blacklistRoutes,
      ...taskRoutes,
      ...rateDraftRoutes,
      ...whatsappRoutes,
      ...announcementRoutes,
      ...helpRoutes,
      ...documentRoutes,
      ...followUpRoutes,
      ...mapRoutes,
      ...feedbackRoutes,
      ...emailRoutes,
      ...aiRoutes,
      ...notificationRoutes,
      { path: 'admin', lazy: lazyDefault(() => import('./AdminHome')) },
      ...orgRoutes,
      ...accessRoutes,
      ...accountDeletionRoutes,
      ...sessionsRoutes,
      ...mastersRoutes,
      ...supplyRoutes,
      ...fleetRoutes,
      ...auditRoutes,
      ...flagRoutes,
      ...legacyRoutes,
      ...(import.meta.env.DEV
        ? [{ path: 'dev/ui', lazy: lazyDefault(() => import('@/features/dev/UiShowcase')) }]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
