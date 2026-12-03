import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Help centre (videos, helpdesk, replay tour) for every signed-in user. */
export const helpRoutes: RouteObject[] = [
  { path: 'help', ...guardedLazy(undefined, () => import('./HelpPage')) },
];
