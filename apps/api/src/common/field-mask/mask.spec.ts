import { Prisma } from '@prisma/client';
import { Confidential } from './field-groups';
import { maskConfidential } from './mask';

class EnquiryDto {
  id = 'e1';
  @Confidential('client_rate') rate = 100;
  @Confidential('margin') profit = 5;
  note = 'ok';
}

const none = new Set<string>();

describe('maskConfidential', () => {
  it('strips decorated DTO properties without the group and keeps the rest', () => {
    const { value, stripped } = maskConfidential(new EnquiryDto(), none);
    expect(value).toEqual({ id: 'e1', note: 'ok' });
    expect([...stripped].sort()).toEqual(['client_rate', 'margin']);
  });

  it('keeps a group the caller holds and reports it as read', () => {
    const { value, read } = maskConfidential(new EnquiryDto(), new Set(['client_rate']));
    expect(value).toEqual({ id: 'e1', rate: 100, note: 'ok' });
    expect([...read]).toEqual(['client_rate']);
  });

  it('strips plain objects by key name, deep, through arrays and nesting', () => {
    const body = {
      data: [
        { id: 1, clientRatePaise: 900, vendorRatePaise: 700, lines: [{ marginPaise: 50, qty: 2 }] },
        { id: 2, outstanding: 10 },
      ],
      meta: { total: 2 },
    };
    const { value } = maskConfidential(body, none);
    expect(JSON.stringify(value)).not.toMatch(/clientRate|marginPaise|outstanding/);
    expect(value).toEqual({
      data: [{ id: 1, vendorRatePaise: 700, lines: [{ qty: 2 }] }, { id: 2 }],
      meta: { total: 2 },
    });
  });

  it('does not touch unrelated keys, dates, decimals, buffers or primitives', () => {
    const at = new Date();
    const dec = new Prisma.Decimal('1.5');
    const buf = Buffer.from('x');
    const { value } = maskConfidential(
      { at, dec, buf, marginNote: 'x', n: null, s: 'clientRate' },
      none,
    );
    expect(value).toEqual({ at, dec, buf, marginNote: 'x', n: null, s: 'clientRate' });
    expect((value as { at: Date }).at).toBe(at);
    expect(maskConfidential('text', none).value).toBe('text');
    expect(maskConfidential(null, none).value).toBeNull();
  });

  it('never mutates its input', () => {
    const input = { clientRate: 1, a: { margin: 2 } };
    maskConfidential(input, none);
    expect(input).toEqual({ clientRate: 1, a: { margin: 2 } });
  });

  it('strips the vendor (buy) rate of allocation lines unless vendor_rate is allowed', () => {
    const row = { after: { lineNo: 1, ratePaise: 5000, nested: [{ ratePaise: 1 }] } };
    expect(JSON.stringify(maskConfidential(row, none).value)).not.toMatch(/ratePaise/);
    expect(maskConfidential(row, new Set(['vendor_rate'])).value).toEqual(row);
  });
});
