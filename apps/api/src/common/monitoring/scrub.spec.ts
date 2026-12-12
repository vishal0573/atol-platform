import type { ErrorEvent } from '@sentry/nestjs';
import { buildSentryOptions, initSentry, sentryEnabled, captureServerError } from './sentry';
import { isClientError, maskText, scrubBreadcrumb, scrubEvent, stripQuery } from './scrub';

describe('Sentry scrubber', () => {
  it('masks phones, emails and tokens in text', () => {
    const out = maskText(
      'OTP for +91 98765 43210 and 9876543210 sent to a.b@x.in with Bearer abc.def-ghi',
    );
    expect(out).not.toMatch(/9876|a\.b@|abc\.def/);
    expect(out).toContain('[phone]');
    expect(out).toContain('[email]');
  });

  it('strips request body, cookies, auth headers, query strings and user', () => {
    const event = {
      type: undefined,
      message: 'failed for 9876543210',
      user: { id: 'u', ip_address: '1.2.3.4' },
      request: {
        url: 'https://api.x/api/v1/auth/reset?token=SECRET',
        query_string: 'token=SECRET',
        cookies: { atol_rt: 'SECRET' },
        data: { password: 'SECRET' },
        headers: { Authorization: 'Bearer SECRET', cookie: 'a=b', 'user-agent': 'jest' },
      },
      exception: { values: [{ type: 'Error', value: 'bad mail a@b.co' }] },
      breadcrumbs: [
        { message: 'call 9876543210', data: { url: '/x?token=SECRET', body: 'SECRET' } },
      ],
    } as unknown as ErrorEvent;
    const out = scrubEvent(event) as ErrorEvent;
    expect(JSON.stringify(out)).not.toContain('SECRET');
    expect(out.request?.headers?.['user-agent']).toBe('jest');
    expect(out.message).toBe('failed for [phone]');
    expect(out.user).toBeUndefined();
    expect(out.exception?.values?.[0]?.value).toBe('bad mail [email]');
  });

  it('stripQuery and breadcrumbs', () => {
    expect(stripQuery('/a/b?x=1#h')).toBe('/a/b');
    expect(scrubBreadcrumb({ message: 'x a@b.co' })?.message).toBe('x [email]');
  });

  it('isClientError: 4xx only', () => {
    expect(isClientError({ getStatus: () => 404 })).toBe(true);
    expect(isClientError({ getStatus: () => 500 })).toBe(false);
    expect(isClientError(new Error('x'))).toBe(false);
  });
});

describe('Sentry disabled without DSN', () => {
  it('builds no options and stays off', () => {
    expect(buildSentryOptions({ SENTRY_DSN: '' })).toBeNull();
    expect(buildSentryOptions({})).toBeNull();
    expect(initSentry({ SENTRY_DSN: '  ' })).toBe(false);
    expect(sentryEnabled()).toBe(false);
    expect(() => captureServerError(new Error('x'))).not.toThrow();
  });

  it('with a DSN: environment, release, no PII, clamped sample rate', () => {
    const o = buildSentryOptions({
      SENTRY_DSN: 'https://k@example.invalid/1',
      APP_ENV: 'staging',
      GIT_SHA: 'abc123',
      SENTRY_TRACES_SAMPLE_RATE: '5',
    });
    expect(o).toMatchObject({
      environment: 'staging',
      release: 'abc123',
      sendDefaultPii: false,
      tracesSampleRate: 1,
    });
  });
});
