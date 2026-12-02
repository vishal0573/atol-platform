import { describe, expect, it } from 'vitest';
import { errorI18nKey, formatIndianNumber, formatInr, isPermissionCode } from './index';

describe('formatInr', () => {
  it('uses Indian digit grouping', () => {
    expect(formatInr(12_500_000)).toBe('₹1,25,000');
    expect(formatIndianNumber(12345678)).toBe('1,23,45,678');
  });
  it('shows paise when asked', () => {
    expect(formatInr(12_345, { showPaise: true })).toBe('₹123.45');
  });
});

describe('helpers', () => {
  it('maps error codes to i18n keys', () => {
    expect(errorI18nKey('VALIDATION_FAILED')).toBe('err.validation_failed');
  });
  it('recognises permission codes', () => {
    expect(isPermissionCode('enquiries.create')).toBe(true);
    expect(isPermissionCode('nope.never')).toBe(false);
  });
});
