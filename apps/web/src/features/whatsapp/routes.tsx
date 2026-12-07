import { Navigate, type RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** WhatsApp inbox, template manager and message log / cost (ATOL-426, 427). */
export const whatsappRoutes: RouteObject[] = [
  { path: 'whatsapp', ...guardedLazy(['wa.inbox'], () => import('./WhatsAppInboxPage')) },
  {
    path: 'whatsapp/templates',
    ...guardedLazy(['comms.templates'], () => import('./TemplatesPage')),
  },
  { path: 'whatsapp/log', ...guardedLazy(['comms.cost'], () => import('./MessageLogPage')) },
  { path: 'whatsapp/:id', ...guardedLazy(['wa.inbox'], () => import('./WhatsAppInboxPage')) },
  // deep links sent by the API (notification `deepLink`)
  { path: 'settings/whatsapp', element: <Navigate to="/whatsapp/templates" replace /> },
  { path: 'settings/whatsapp/cost', element: <Navigate to="/whatsapp/log" replace /> },
];
