import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Email shared inbox, SLA scorecard and mailbox settings (ATOL-506, 507, 508, 525). */
export const emailRoutes: RouteObject[] = [
  { path: 'email', ...guardedLazy(['email.inbox'], () => import('./EmailInboxPage')) },
  { path: 'email/sla', ...guardedLazy(['email.report'], () => import('./EmailSlaPage')) },
  { path: 'email/accounts', ...guardedLazy(['email.connect'], () => import('./AccountsPage')) },
  { path: 'email/:id', ...guardedLazy(['email.inbox'], () => import('./EmailInboxPage')) },
];
