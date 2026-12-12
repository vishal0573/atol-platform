import { describe, expect, it } from 'vitest';
import { vehicleRegNo, normalizeRegNo } from './validation';

describe('vehicleRegNo', () => {
  it.each(['MH12AB1234', 'DL1CAB1234', 'KA01A1234', '22BH1234AB', 'mh 12-ab 1234'])(
    'accepts %s',
    (v) => expect(vehicleRegNo.safeParse(v).success).toBe(true),
  );
  it.each(['', 'MH12', '1234', 'ABCDEFGH', '22BH12AB'])('rejects %s', (v) =>
    expect(vehicleRegNo.safeParse(v).success).toBe(false),
  );
  it('normalises', () => expect(normalizeRegNo('mh 12-ab 1234')).toBe('MH12AB1234'));
});
