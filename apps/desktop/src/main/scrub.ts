/** Pure event scrubbing (no electron/sentry import) so it is unit-testable. Mirrors apps/web/src/lib/sentry.ts. */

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

interface ScrubbableEvent {
  request?: { url?: string };
  user?: unknown;
  message?: string;
  exception?: { values?: Array<{ value?: string }> };
  breadcrumbs?: Array<{ message?: string; data?: Record<string, unknown> }>;
}

/** beforeSend: no request bodies/cookies/headers/query strings, no user, no phone/email in messages. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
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
        if (typeof data[k] === 'string') data[k] = scrubUrl(data[k]);
      }
      delete data['request_body'];
      delete data['response_body'];
      delete data['body'];
    }
    return { ...b, message: b.message ? scrubText(b.message) : b.message, data };
  });
  return event;
}
