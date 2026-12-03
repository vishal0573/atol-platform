import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const MANAGE = ['docs.manage' as const];

/** Document store (ATOL-618). Staff with docs.manage; the API scopes every row. */
export const documentRoutes: RouteObject[] = [
  { path: 'documents', ...guardedLazy(MANAGE, () => import('./DocumentsPage')) },
  { path: 'documents/:id', ...guardedLazy(MANAGE, () => import('./DocumentsPage')) },
];
