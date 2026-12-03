import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Client feedback and vendor leaderboard (ATOL-618). */
export const feedbackRoutes: RouteObject[] = [
  { path: 'reports/feedback', ...guardedLazy(['feedback.view'], () => import('./FeedbackPage')) },
  {
    path: 'reports/leaderboard',
    ...guardedLazy(['scores.league'], () => import('./LeaderboardPage')),
  },
];
