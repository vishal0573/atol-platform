import type { Breadcrumb, ErrorEvent, EventHint } from '@sentry/nestjs';

/**
 * Privacy scrubbing for Sentry events: nothing a user typed (bodies, cookies, tokens, phone numbers, emails) leaves the
 * server. Pure functions so they are unit-tested without the SDK being initialised.
 */

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Indian mobiles (+91 / 91 / 0 prefix optional) and any other 10-15 digit run that looks like a phone number.
const PHONE_RE = /(?<![\w.])(?:\+?\d[\s-]?){10,15}(?![\w])/g;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g;

/** Masks emails, phone numbers and bearer / JWT tokens inside free text. */
export function maskText(text: string): string {
  return text
    .replace(BEARER_RE, '$1 [token]')
    .replace(JWT_RE, '[token]')
    .replace(EMAIL_RE, '[email]')
    .replace(PHONE_RE, '[phone]');
}

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-hub-signature',
  'x-hub-signature-256',
]);

/** Query strings are dropped entirely from URLs (they carry OTPs, reset tokens, share-link tokens). */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return maskText(cut === -1 ? url : url.slice(0, cut));
}

function scrubHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k] = SENSITIVE_HEADERS.has(k.toLowerCase()) ? '[redacted]' : v;
  }
  return out;
}

/** Sentry `beforeSend`: strips request data and masks personal data in messages and exception values. */
export function scrubEvent<T extends ErrorEvent>(event: T, _hint?: EventHint): T | null {
  const req = event.request;
  if (req) {
    delete req.data;
    delete req.cookies;
    delete req.query_string;
    if (req.url) req.url = stripQuery(req.url);
    if (req.headers) req.headers = scrubHeaders(req.headers) as typeof req.headers;
  }
  delete event.user;
  if (event.message) event.message = maskText(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = maskText(ex.value);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .map((b) => scrubBreadcrumb(b))
      .filter((b): b is Breadcrumb => b !== null);
  }
  if (event.extra) delete event.extra['request'];
  return event;
}

/** Sentry `beforeBreadcrumb`: no bodies, no query strings, masked messages. */
export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.message) b.message = maskText(b.message);
  const data = b.data as Record<string, unknown> | undefined;
  if (data) {
    for (const key of ['url', 'to', 'from']) {
      const v = data[key];
      if (typeof v === 'string') data[key] = stripQuery(v);
    }
    for (const key of ['body', 'request_body', 'response_body', 'cookies', 'headers'])
      delete data[key];
  }
  return b;
}

/** True for errors that must not be reported: expected client errors (any HttpException below 500). */
export function isClientError(exception: unknown): boolean {
  if (typeof exception !== 'object' || exception === null) return false;
  const e = exception as { status?: unknown; getStatus?: () => number };
  const status = typeof e.getStatus === 'function' ? e.getStatus() : e.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}
