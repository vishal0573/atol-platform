import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Own-fleet availability (ATOL-306). */
export const fleetRoutes: RouteObject[] = [
  { path: 'fleet', ...guardedLazy(['ownfleet.update'], () => import('./FleetPage')) },
];
