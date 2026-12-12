import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Feature flags and requests for new scope (US-M16-10), both behind `config.flags`. */
export const flagRoutes: RouteObject[] = [
  {
    path: 'admin/feature-flags',
    ...guardedLazy(['config.flags'], () => import('./FeatureFlagsPage')),
  },
  {
    path: 'admin/scope-requests',
    ...guardedLazy(['config.flags'], () => import('./ScopeRequestsPage')),
  },
  {
    path: 'admin/integrations',
    ...guardedLazy(['config.manage'], () => import('../integrations/IntegrationsPage')),
  },
];
