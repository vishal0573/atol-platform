import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Home dashboard (`/` is wired in the router index route), explicit kinds and the funnels report. */
export const dashboardRoutes: RouteObject[] = [
  {
    path: 'dashboards/:kind',
    ...guardedLazy(['dashboards.view'], () => import('./DashboardPage')),
  },
  { path: 'reports/funnels', ...guardedLazy(['analytics.funnels'], () => import('./FunnelsPage')) },
];
