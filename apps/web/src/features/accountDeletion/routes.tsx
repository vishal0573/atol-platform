import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Admin > account deletion requests (same permission as user sessions/access). */
export const accountDeletionRoutes: RouteObject[] = [
  {
    path: 'admin/account-deletions',
    ...guardedLazy(['access.sessions'], () => import('./AccountDeletionRequestsPage')),
  },
];
