import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VENDORS = ['vendors.view' as const];

/** Broker network (ATOL-305). Pages are lazy chunks guarded by the same permission as the menu. */
export const supplyRoutes: RouteObject[] = [
  { path: 'brokers', ...guardedLazy(VENDORS, () => import('./BrokersPage')) },
  { path: 'brokers/vendors/:id', ...guardedLazy(VENDORS, () => import('./VendorDetailPage')) },
  { path: 'brokers/:tab', ...guardedLazy(VENDORS, () => import('./BrokersPage')) },
];
