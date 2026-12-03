import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VIEW = ['placements.view' as const];

/** Placement screens (ATOL-317, ATOL-318). Each page is its own chunk. */
export const placementRoutes: RouteObject[] = [
  { path: 'placements', ...guardedLazy(VIEW, () => import('./PlacementsPage')) },
  {
    path: 'placements/new',
    ...guardedLazy(['placements.create'], () => import('./PlacementFormPage')),
  },
  { path: 'placements/:id', ...guardedLazy(VIEW, () => import('./PlacementDetailPage')) },
];
