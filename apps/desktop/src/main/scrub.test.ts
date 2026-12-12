import { describe, expect, it } from 'vitest';
import { scrubEvent, scrubText, scrubUrl } from './scrub';

describe('scrub', () => {
  it('masks phone and email', () => {
    expect(scrubText('call +91 9876543210 or a@b.in')).toBe('call [phone] or [email]');
  });
  it('drops query and hash', () => {
    expect(scrubUrl('atol://app/x?token=1#h')).toBe('atol://app/x');
  });
  it('scrubs events', () => {
    const e = scrubEvent({
      request: { url: 'https://a/b?t=1', headers: { cookie: 'x' } },
      user: { id: '1' },
      message: 'mail a@b.in',
      exception: { values: [{ value: 'phone 9876543210' }] },
      breadcrumbs: [{ message: 'x@y.com', data: { url: '/p?q=1', body: 'secret' } }],
    });
    expect(e.request).toEqual({ url: 'https://a/b' });
    expect(e.user).toBeUndefined();
    expect(e.message).toBe('mail [email]');
    expect(e.exception?.values?.[0]?.value).toBe('phone [phone]');
    expect(e.breadcrumbs?.[0]).toEqual({ message: '[email]', data: { url: '/p' } });
  });
});
