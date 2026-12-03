import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useRef } from 'react';
import type { AxiosRequestConfig } from 'axios';
import { withIdempotencyKey } from '@/api/axios';

export interface IdempotentMutationOptions<TVars, TData> {
  /** Receives the config carrying the `Idempotency-Key` header: pass it to the axios call. */
  mutationFn: (vars: TVars, config: AxiosRequestConfig) => Promise<TData>;
  /** Query keys refetched after success. */
  invalidate?: QueryKey[];
  onSuccess?: (data: TData, vars: TVars) => unknown;
}

/**
 * Mutation that sends a stable `Idempotency-Key` (doc 10 s3.2): the same key is reused when the
 * same payload is retried (network error, double click), and renewed after success or when the
 * payload changes, so the server never replays an old result for a new request.
 */
export function useIdempotentMutation<TVars, TData = unknown>({
  mutationFn,
  invalidate,
  onSuccess,
}: IdempotentMutationOptions<TVars, TData>) {
  const qc = useQueryClient();
  const last = useRef<{ sig: string; key: string } | null>(null);

  return useMutation<TData, unknown, TVars>({
    mutationFn: (vars) => {
      const sig = JSON.stringify(vars ?? null);
      if (!last.current || last.current.sig !== sig) {
        last.current = { sig, key: crypto.randomUUID() };
      }
      return mutationFn(vars, withIdempotencyKey(last.current.key));
    },
    onSuccess: async (data, vars) => {
      last.current = null;
      await Promise.all((invalidate ?? []).map((queryKey) => qc.invalidateQueries({ queryKey })));
      await onSuccess?.(data, vars);
    },
  });
}
