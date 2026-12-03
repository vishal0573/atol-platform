import { diffAudit } from './audit-query.service';

describe('audit diff masking', () => {
  const before = { status: 'OPEN', clientRatePaise: 100, marginPaise: 5 };
  const after = { status: 'QUOTING', clientRatePaise: 120, marginPaise: 5 };
  it('shows values for fields the viewer may see', () => {
    expect(diffAudit(before, after, new Set(['client_rate']))).toEqual([
      { field: 'clientRatePaise', before: 100, after: 120 },
      { field: 'status', before: 'OPEN', after: 'QUOTING' },
    ]);
  });
  it('masks confidential fields without the group, keeping only "changed"', () => {
    expect(diffAudit(before, after, new Set())).toEqual([
      { field: 'clientRatePaise', masked: true },
      { field: 'status', before: 'OPEN', after: 'QUOTING' },
    ]);
  });
  it('handles creates and deletes (null side)', () => {
    expect(diffAudit(null, { a: 1 }, new Set())).toEqual([
      { field: 'a', before: undefined, after: 1 },
    ]);
  });
  it('masks nested confidential keys inside non-confidential fields (recursive)', () => {
    const b = { lines: [{ qty: 1, targetRatePaise: 10 }], data: { ratePaise: 5, vendorId: 'v' } };
    const a = { lines: [{ qty: 2, targetRatePaise: 20 }], data: { ratePaise: 6, vendorId: 'v' } };
    const out = JSON.stringify(diffAudit(b, a, new Set()));
    expect(out).not.toMatch(/targetRatePaise|ratePaise/);
    expect(out).toContain('"qty":2');
    expect(JSON.stringify(diffAudit(b, a, new Set(['client_rate', 'vendor_rate'])))).toContain(
      'ratePaise',
    );
  });
  it('treats the vendor rate (ratePaise) as confidential at the top level', () => {
    expect(diffAudit({ ratePaise: 1 }, { ratePaise: 2 }, new Set())).toEqual([
      { field: 'ratePaise', masked: true },
    ]);
  });
});
