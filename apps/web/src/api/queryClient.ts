import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { handleApiError } from './errorHandler';
import { toAppError } from './problem';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { silent?: boolean };
    mutationMeta: { silent?: boolean };
  }
}

/** Defaults from docs/architecture/10 s3.3: GET retry 2 (never on 4xx), mutations 0, staleTime 30 s. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // Background refetch failures keep stale data on screen; only toast when nothing is shown.
        if (query.state.data !== undefined) return;
        handleApiError(error, { silent: query.meta?.silent ?? true }); // list/detail screens show ErrorState
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _v, _c, mutation) => {
        handleApiError(error, { silent: mutation.meta?.silent });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          const e = toAppError(error);
          return failureCount < 2 && (e.status === 0 || e.status >= 500);
        },
      },
      mutations: { retry: 0 },
    },
  });
}
