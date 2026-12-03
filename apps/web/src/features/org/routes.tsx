import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VIEW = ['org.view' as const];

/** Organisation admin routes (ATOL-204). Each page is its own chunk. */
export const orgRoutes: RouteObject[] = [
  { path: 'admin/org-chart', ...guardedLazy(VIEW, () => import('./OrgChartPage')) },
  { path: 'admin/org', ...guardedLazy(VIEW, () => import('./OrgStructurePage')) },
  { path: 'admin/org/branches/:id', ...guardedLazy(VIEW, () => import('./BranchDetailPage')) },
  { path: 'admin/employees', ...guardedLazy(VIEW, () => import('./EmployeesPage')) },
  {
    path: 'admin/employees/new',
    ...guardedLazy(['employees.manage'], () => import('./EmployeePage')),
  },
  { path: 'admin/employees/:id', ...guardedLazy(VIEW, () => import('./EmployeePage')) },
  { path: 'admin/levels', ...guardedLazy(VIEW, () => import('./LevelsPage')) },
  { path: 'admin/holidays', ...guardedLazy(VIEW, () => import('./HolidaysPage')) },
];
