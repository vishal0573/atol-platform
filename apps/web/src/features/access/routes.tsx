import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** Access-control admin routes (ATOL-210) and the user sessions screen (ATOL-209). */
export const accessRoutes: RouteObject[] = [
  { path: 'admin/roles', ...guardedLazy(['access.roles'], () => import('./RolesPage')) },
  { path: 'admin/roles/:id', ...guardedLazy(['access.roles'], () => import('./RoleDetailPage')) },
  {
    path: 'admin/field-groups',
    ...guardedLazy(['access.roles', 'access.field_groups'], () => import('./FieldMatrixPage')),
  },
  {
    path: 'admin/user-access',
    ...guardedLazy(['access.roles', 'access.sessions'], () => import('./UserAccessLookupPage')),
  },
  {
    path: 'admin/user-access/:userId',
    ...guardedLazy(['access.roles', 'access.sessions'], () => import('./UserAccessPage')),
  },
];
