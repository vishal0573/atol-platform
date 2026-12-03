import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Map view of vendors and requirements (ATOL-630). */
export const mapRoutes: RouteObject[] = [
  { path: 'maps', ...guardedLazy(['maps.view'], () => import('./MapsPage')) },
];
