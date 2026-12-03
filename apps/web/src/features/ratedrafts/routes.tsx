import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** WhatsApp rate drafts (ATOL-620 screens). The notification deep link is /whatsapp/rate-drafts/:id. */
export const rateDraftRoutes: RouteObject[] = [
  { path: 'whatsapp/rate-drafts', ...guardedLazy(['wa.inbox'], () => import('./RateDraftsPage')) },
  {
    path: 'whatsapp/rate-drafts/:id',
    ...guardedLazy(['wa.inbox'], () => import('./RateDraftsPage')),
  },
];
