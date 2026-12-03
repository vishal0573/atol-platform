import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const finderRoutes: RouteObject[] = [
  { path: 'reports/vendor-finder', ...guardedLazy(['finder.view'], () => import('./FinderPage')) },
];
