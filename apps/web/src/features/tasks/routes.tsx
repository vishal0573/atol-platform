import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VIEW = ['tasks.view' as const];

/** Task and escalation screens (ATOL-417). */
export const taskRoutes: RouteObject[] = [
  { path: 'tasks', ...guardedLazy(VIEW, () => import('./TasksPage')) },
  { path: 'tasks/:id', ...guardedLazy(VIEW, () => import('./TaskDetailPage')) },
  { path: 'escalations', ...guardedLazy(VIEW, () => import('./EscalationBoardPage')) },
];
