import { describe, expect, it } from 'vitest';
import { formatMobile } from './phone';

describe('formatMobile', () => {
  it('shows stored 91XXXXXXXXXX as 98111 00001', () => {
    expect(formatMobile('919811100001')).toBe('98111 00001');
    expect(formatMobile('9811100001')).toBe('98111 00001');
    expect(formatMobile('+91 98111 00001')).toBe('98111 00001');
  });
  it('handles empty and unparsable values', () => {
    expect(formatMobile(null)).toBe('');
    expect(formatMobile('abc')).toBe('abc');
  });
});
