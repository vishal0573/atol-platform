import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Announcement inbox and sender tools (ATOL-617). Everyone signed in may read their own. */
export const announcementRoutes: RouteObject[] = [
  { path: 'announcements', ...guardedLazy(undefined, () => import('./AnnouncementsPage')) },
  { path: 'announcements/:id', ...guardedLazy(undefined, () => import('./AnnouncementsPage')) },
];
