import { useRef } from 'react';

/**
 * Idempotency-Key helper for create/update mutations (doc 10 s3.2).
 * The same key is reused while the payload is unchanged (a retry after a network failure must not
 * create a second record); a different payload gets a fresh key, otherwise the API answers
 * IDEMPOTENCY_KEY_REUSED. Call `done()` after success so the next submit starts clean.
 */
export function useIdempotencyKey() {
  const ref = useRef<{ body: string; key: string } | null>(null);
  return {
    keyFor(body: unknown): string {
      const s = JSON.stringify(body ?? null);
      if (!ref.current || ref.current.body !== s) {
        ref.current = { body: s, key: crypto.randomUUID() };
      }
      return ref.current.key;
    },
    done(): void {
      ref.current = null;
    },
  };
}
