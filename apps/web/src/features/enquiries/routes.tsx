import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const VIEW = ['enquiries.view' as const];

/** Enquiry screens (ATOL-311, ATOL-312). Each page is its own chunk. */
export const enquiryRoutes: RouteObject[] = [
  { path: 'enquiries', ...guardedLazy(VIEW, () => import('./EnquiriesPage')) },
  {
    path: 'enquiries/new',
    ...guardedLazy(['enquiries.create'], () => import('./EnquiryFormPage')),
  },
  { path: 'enquiries/:id', ...guardedLazy(VIEW, () => import('./EnquiryDetailPage')) },
  {
    path: 'enquiries/:id/edit',
    ...guardedLazy(['enquiries.create'], () => import('./EnquiryFormPage')),
  },
  {
    path: 'enquiries/:id/post',
    ...guardedLazy(['enquiries.post'], () => import('./EnquiryPostPage')),
  },
];
