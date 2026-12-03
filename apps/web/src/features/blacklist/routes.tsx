import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const blacklistRoutes: RouteObject[] = [
  { path: 'blacklist', ...guardedLazy(['blacklist.view'], () => import('./BlacklistPage')) },
];
