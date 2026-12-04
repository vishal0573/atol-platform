import { backOff } from 'exponential-backoff';

export interface ConnectRetryOptions {
  maxAttempts: number;
  maxDelayMs: number;
  startDelayMs?: number;
  log: (msg: string) => void;
}

/**
 * Connects at start-up, retrying with exponential backoff and jitter (D-LT-10): a database that is briefly unreachable
 * (restart, relay hiccup, Prisma P1001) must not kill the process on its first try. After `maxAttempts` the last error
 * is thrown so the process exits and PM2 restarts it with its own backoff. Messages carry the error text only, never
 * the connection string.
 */
export function connectWithRetry(connect: () => Promise<unknown>, o: ConnectRetryOptions) {
  return backOff(() => connect(), {
    numOfAttempts: Math.max(1, o.maxAttempts),
    startingDelay: o.startDelayMs ?? 1000,
    maxDelay: o.maxDelayMs,
    timeMultiple: 2,
    jitter: 'full',
    retry: (e: unknown, attempt: number) => {
      const reason = String((e as Error)?.message ?? e)
        .split('\n')
        .filter(Boolean)
        .pop();
      o.log(`Database not reachable (attempt ${attempt}/${o.maxAttempts}): ${reason}; retrying`);
      return true;
    },
  });
}
