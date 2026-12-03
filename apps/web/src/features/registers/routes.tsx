import { Navigate, type RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const registerRoutes: RouteObject[] = [
  { path: 'reports', element: <Navigate to="/reports/registers/enquiries" replace /> },
  { path: 'reports/registers', element: <Navigate to="/reports/registers/enquiries" replace /> },
  {
    path: 'reports/registers/:name',
    ...guardedLazy(['reports.registers'], () => import('./RegistersPage')),
  },
  {
    path: 'communication/cost',
    ...guardedLazy(['comms.cost'], () => import('./CommCostPage')),
  },
];
