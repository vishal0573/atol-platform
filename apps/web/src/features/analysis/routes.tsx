import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const analysisRoutes: RouteObject[] = [
  {
    path: 'reports/rate-analysis',
    ...guardedLazy(['rates.analysis'], () => import('./RateAnalysisPage')),
  },
  {
    path: 'reports/rate-analysis/import/:batchId/unresolved',
    ...guardedLazy(['rates.import'], () => import('./UnresolvedPage')),
  },
];
