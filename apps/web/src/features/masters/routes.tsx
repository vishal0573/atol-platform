import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const MASTERS = ['masters.view' as const, 'clients.view' as const];
const IMPORT = ['import.run' as const];
const CONFIG = ['config.manage' as const];

/** Masters (ATOL-216), Excel import wizard (ATOL-217) and settings (ATOL-221). Each page is its own chunk. */
export const mastersRoutes: RouteObject[] = [
  { path: 'admin/masters', ...guardedLazy(MASTERS, () => import('./MastersPage')) },
  { path: 'admin/masters/:tab', ...guardedLazy(MASTERS, () => import('./MastersPage')) },
  { path: 'admin/imports', ...guardedLazy(IMPORT, () => import('../imports/ImportsPage')) },
  {
    path: 'admin/imports/new/:type',
    ...guardedLazy(IMPORT, () => import('../imports/ImportWizard')),
  },
  { path: 'admin/imports/:id', ...guardedLazy(IMPORT, () => import('../imports/ImportWizard')) },
  { path: 'admin/settings', ...guardedLazy(CONFIG, () => import('../settings/SettingsPage')) },
  { path: 'admin/settings/:tab', ...guardedLazy(CONFIG, () => import('../settings/SettingsPage')) },
];
