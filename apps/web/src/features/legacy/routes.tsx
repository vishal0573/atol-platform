import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const legacyRoutes: RouteObject[] = [
  { path: 'admin/integration', ...guardedLazy(['integration.view'], () => import('./LegacyPage')) },
  // notification deepLink
  {
    path: 'integration/legacy',
    ...guardedLazy(['integration.view'], () => import('./LegacyPage')),
  },
];
