import type { RouteObject } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { PublicLayout } from './PublicLayout';

/**
 * Public token pages. They sit at the router root, outside `RequireAuth` and the app layout, so they open the
 * same way when logged out or logged in. The page is the credential holder: there is no staff session here.
 */
export const publicRoutes: RouteObject[] = [
  {
    element: <PublicLayout />,
    errorElement: <ErrorState onRetry={() => window.location.reload()} />,
    children: [
      {
        path: '/q/:token',
        lazy: async () => ({ Component: (await import('./QuotePage')).default }),
      },
      {
        path: '/feedback/:token',
        lazy: async () => ({ Component: (await import('./FeedbackPublicPage')).default }),
      },
    ],
  },
];
