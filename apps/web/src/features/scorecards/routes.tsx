import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const PERM = ['scores.league' as const, 'scores.view' as const];

export const scorecardRoutes: RouteObject[] = [
  { path: 'reports/scorecards', ...guardedLazy(PERM, () => import('./LeaguePage')) },
  {
    path: 'reports/scorecards/:subjectType/:subjectId',
    ...guardedLazy(['scores.view'], () => import('./ScorecardPage')),
  },
];
