import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';
import { APPROVAL_PERMISSIONS } from './menu';

/** Approvals inbox (US-M21-08). The server lists only what the caller may decide inside their scope. */
export const approvalRoutes: RouteObject[] = [
  { path: 'approvals', ...guardedLazy(APPROVAL_PERMISSIONS, () => import('./ApprovalsPage')) },
];
