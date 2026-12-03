import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VIEW = ['tasks.view' as const];

/** Follow-up calendar (ATOL-618). */
export const followUpRoutes: RouteObject[] = [
  { path: 'follow-ups', ...guardedLazy(VIEW, () => import('./FollowUpsPage')) },
  { path: 'follow-ups/:id', ...guardedLazy(VIEW, () => import('./FollowUpsPage')) },
];
