import { useEffect } from 'react';
import { useRouteError } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { reportRouteError } from '@/lib/sentry';

/** Shared react-router errorElement: reports the route error once, then shows the retry state. */
export function RouteErrorElement() {
  const error = useRouteError();
  useEffect(() => {
    reportRouteError(error);
  }, [error]);
  return <ErrorState onRetry={() => window.location.reload()} />;
}
