import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const scheduleRoutes: RouteObject[] = [
  {
    path: 'reports/schedules',
    ...guardedLazy(['reports.schedule'], () => import('./SchedulesPage')),
  },
];
