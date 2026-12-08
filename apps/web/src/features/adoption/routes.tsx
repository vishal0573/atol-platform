import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const adoptionRoutes: RouteObject[] = [
  {
    path: 'reports/app-adoption',
    ...guardedLazy(['quotes.adoption'], () => import('./AdoptionPage')),
  },
];
