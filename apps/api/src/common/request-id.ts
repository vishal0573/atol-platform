import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Returns the request id: a sane incoming X-Request-Id header, else a new UUID. The value is written back to the
 * request headers so pino-http and the nestjs-cls middleware (whichever runs first) agree on one id.
 */
export function ensureRequestId(req: IncomingMessage): string {
  const incoming = req.headers['x-request-id'];
  const value = Array.isArray(incoming) ? incoming[0] : incoming;
  if (value && SAFE_ID.test(value)) return value;
  const id = randomUUID();
  req.headers['x-request-id'] = id;
  return id;
}
