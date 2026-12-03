import type { ReactNode } from 'react';
import { toAppError } from '@/api/problem';
import { EmptyState, type EmptyStateProps } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Forbidden } from './Forbidden';
import { PageSkeleton, type PageSkeletonProps } from './PageSkeleton';

/** The subset of a TanStack Query result this wrapper needs. */
export interface QueryLike<T> {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching?: boolean;
  error: unknown;
  refetch: () => unknown;
}

export interface QueryStateProps<T> {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
  /** Defaults to empty arrays and null/undefined. */
  isEmpty?: (data: T) => boolean;
  skeleton?: PageSkeletonProps;
  empty?: EmptyStateProps;
}

const defaultIsEmpty = (d: unknown): boolean => d == null || (Array.isArray(d) && d.length === 0);

/**
 * One wrapper that switches loading / forbidden / error / empty / data for a list or detail
 * (ATOL-013). Stale data stays visible when a background refetch fails.
 */
export function QueryState<T>({
  query,
  children,
  isEmpty = defaultIsEmpty,
  skeleton,
  empty,
}: QueryStateProps<T>) {
  if (query.data === undefined) {
    if (query.isPending) return <PageSkeleton delay={300} {...skeleton} />;
    if (query.isError) {
      if (toAppError(query.error).status === 403) return <Forbidden />;
      return (
        <ErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      );
    }
  }
  const data = query.data as T;
  if (isEmpty(data)) return <EmptyState {...empty} />;
  return <>{children(data)}</>;
}
