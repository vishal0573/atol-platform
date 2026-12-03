import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** `/me/devices`: every signed-in user. */
export const sessionsRoutes: RouteObject[] = [
  { path: 'me/devices', ...guardedLazy(undefined, () => import('./MyDevicesPage')) },
];
