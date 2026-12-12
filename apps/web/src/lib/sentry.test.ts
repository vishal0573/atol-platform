import type { ErrorEvent } from '@sentry/react';
import { describe, expect, it } from 'vitest';
import { scrubEvent, scrubText, scrubUrl } from './sentry';

describe('sentry scrubbing', () => {
  it('removes phone numbers and e-mails from text', () => {
    expect(scrubText('call +91 9876543210 or a.b@atol.in now')).toBe('call [phone] or [email] now');
  });

  it('drops query string and hash from URLs', () => {
    expect(scrubUrl('https://x.test/q/abc?token=1#h')).toBe('https://x.test/q/abc');
  });

  it('strips request data, user and breadcrumb bodies', () => {
    const event = {
      type: undefined,
      message: 'failed for 9876543210',
      user: { id: '1', email: 'a@b.co' },
      request: {
        url: 'https://x.test/a?x=1',
        data: { password: 'p' },
        cookies: { a: 'b' },
        headers: { Authorization: 'Bearer t' },
      },
      breadcrumbs: [
        {
          type: 'http',
          message: 'mail a@b.co',
          data: { url: '/api/v1/me?x=1', request_body: '{"p":1}', method: 'POST' },
        },
      ],
    } as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.request).toEqual({ url: 'https://x.test/a' });
    expect(out.user).toBeUndefined();
    expect(out.message).toBe('failed for [phone]');
    expect(out.breadcrumbs?.[0]?.message).toBe('mail [email]');
    expect(out.breadcrumbs?.[0]?.data).toEqual({ url: '/api/v1/me', method: 'POST' });
  });
});

describe('reportRouteError', () => {
  it('is a no-op when Sentry is off and skips 4xx route responses', async () => {
    const { reportRouteError } = await import('./sentry');
    expect(() => reportRouteError(new Error('x'))).not.toThrow();
    expect(() =>
      reportRouteError({ status: 404, statusText: 'Not Found', internal: true, data: null }),
    ).not.toThrow();
  });
});
