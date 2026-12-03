import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

export const quoteRoutes: RouteObject[] = [
  { path: 'quotes/import', ...guardedLazy(['quotes.assist'], () => import('./QuoteImportPage')) },
  {
    path: 'quotes/import/:id',
    ...guardedLazy(['quotes.assist'], () => import('./QuoteImportPage')),
  },
];
