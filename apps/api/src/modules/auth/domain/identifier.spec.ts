import { normalizeMobile, parseIdentifier } from './identifier';

describe('identifier parsing', () => {
  it('lower-cases emails', () => {
    expect(parseIdentifier('  Admin@ATOL.local ')).toEqual({
      kind: 'email',
      value: 'admin@atol.local',
    });
  });
  it('normalises Indian mobiles to E.164 digits', () => {
    expect(normalizeMobile('98765 43210')).toBe('919876543210');
    expect(normalizeMobile('+91 9876543210')).toBe('919876543210');
  });
  it('rejects junk', () => {
    expect(parseIdentifier('12345')).toBeNull();
  });
});
