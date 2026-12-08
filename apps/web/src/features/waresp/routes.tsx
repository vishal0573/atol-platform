import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const waRespRoutes: RouteObject[] = [
  {
    path: 'reports/whatsapp-response',
    ...guardedLazy(['wa.report'], () => import('./WaResponsePage')),
  },
];
