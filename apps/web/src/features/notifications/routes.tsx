import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Notification list and preferences: every signed-in user (ATOL-430). */
export const notificationRoutes: RouteObject[] = [
  { path: 'notifications', ...guardedLazy(undefined, () => import('./NotificationsPage')) },
  {
    path: 'me/notifications/preferences',
    ...guardedLazy(undefined, () => import('./PreferencesPage')),
  },
];
