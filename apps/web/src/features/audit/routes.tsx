import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Audit log viewer (ATOL-323). */
export const auditRoutes: RouteObject[] = [
  { path: 'admin/audit', ...guardedLazy(['audit.view'], () => import('./AuditPage')) },
];
