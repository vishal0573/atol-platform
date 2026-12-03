import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const rateRoutes: RouteObject[] = [
  { path: 'rates', ...guardedLazy(['rates.view'], () => import('./RatesPage')) },
];
