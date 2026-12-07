import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const slaRoutes: RouteObject[] = [
  { path: 'reports/sla', ...guardedLazy(['tasks.sla_report'], () => import('./SlaReportPage')) },
];
