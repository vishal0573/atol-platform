import * as Sentry from '@sentry/react';
import { isRouteErrorResponse } from 'react-router-dom';

const PHONE = /(?:\+?91[\s-]?)?[6-9]\d{9}\b/g;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

/** Replace phone numbers and e-mail addresses in free text. */
export function scrubText(s: string): string {
  return s.replace(EMAIL, '[email]').replace(PHONE, '[phone]');
}

/** Drop the query string and hash of a URL (tokens and search terms live there). */
export function scrubUrl(u: string): string {
  return u.replace(/[?#].*$/, '');
}

/** beforeSend: no request bodies/cookies/headers/query strings, no user, no phone/email in messages. */
export function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.request) {
    event.request = event.request.url ? { url: scrubUrl(event.request.url) } : {};
  }
  delete event.user;
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubText(ex.value);
  }
  event.breadcrumbs = (event.breadcrumbs ?? []).map((b) => {
    const data = b.data ? { ...b.data } : undefined;
    if (data) {
      for (const k of ['url', 'from', 'to']) {
        if (typeof data[k] === 'string') data[k] = scrubUrl(data[k] as string);
      }
      delete data['request_body'];
      delete data['response_body'];
      delete data['body'];
    }
    return { ...b, message: b.message ? scrubText(b.message) : b.message, data };
  });
  return event;
}

/** Initialise error monitoring. Off when VITE_SENTRY_DSN is empty. No session replay, no PII. */
export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_APP_ENV || import.meta.env.MODE,
    release: import.meta.env.VITE_APP_VERSION
      ? `atol-web@${import.meta.env.VITE_APP_VERSION}`
      : undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  });
}

/** Report an error caught by an error boundary (no-op when Sentry is off). */
export function reportBoundaryError(
  error: unknown,
  info?: { componentStack?: string | null },
): void {
  if (!Sentry.getClient()) return;
  Sentry.captureException(error, {
    contexts: info?.componentStack ? { react: { componentStack: info.componentStack } } : undefined,
  });
}

/** Report an error caught by a react-router errorElement (no-op when Sentry is off; 4xx route responses are not errors). */
export function reportRouteError(error: unknown): void {
  if (isRouteErrorResponse(error) && error.status < 500) return;
  if (!Sentry.getClient()) return;
  Sentry.captureException(error instanceof Error ? error : new Error(describeRouteError(error)));
}

function describeRouteError(error: unknown): string {
  if (isRouteErrorResponse(error)) return `Route error ${error.status} ${error.statusText}`;
  return typeof error === 'string' ? error : 'Unknown route error';
}
