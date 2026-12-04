import type Redis from 'ioredis';

/** Reconnect delay for pub/sub clients: 200 ms growing by 200 ms per attempt, capped at 5 s (never gives up). */
export const pubSubRetryStrategy = (times: number): number => Math.min(times * 200, 5000);

/** Logs at most one error per `intervalMs`, counting the ones it swallowed. Message text only, never URLs. */
export function rateLimitedErrorLog(
  warn: (msg: string) => void,
  label: string,
  intervalMs = 30_000,
  now: () => number = Date.now,
): (err: Error) => void {
  let last = -Infinity;
  let skipped = 0;
  return (err) => {
    if (now() - last < intervalMs) {
      skipped++;
      return;
    }
    warn(
      `${label}: ${err.message}${skipped ? ` (${skipped} similar error(s) in the last ${Math.round(intervalMs / 1000)}s)` : ''}`,
    );
    last = now();
    skipped = 0;
  };
}

/**
 * A duplicate of the shared connection for Socket.IO's Redis adapter (pub or sub). Reconnection is explicit (the
 * adapter cannot work after a permanent disconnect) and errors are logged, rate limited, instead of swallowed.
 */
export function createPubSubClient(base: Redis, label: string, warn: (msg: string) => void): Redis {
  const client = base.duplicate({ retryStrategy: pubSubRetryStrategy });
  client.on('error', rateLimitedErrorLog(warn, `${label} Redis error`));
  return client;
}
