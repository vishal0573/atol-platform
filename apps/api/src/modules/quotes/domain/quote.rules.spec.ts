import {
  capQty,
  compareRows,
  diffQuote,
  evaluateDeadline,
  isLiveForSummary,
  QuoteValues,
  totalPaise,
} from './quote.rules';

const now = new Date('2026-12-03T10:00:00Z');
const before = new Date('2026-12-03T11:00:00Z');
const after = new Date('2026-12-03T09:00:00Z');
const base = {
  now,
  policy: 'ACCEPT_FLAGGED' as const,
  selectionStarted: false,
  canOverride: false,
};

describe('late-quote policy (doc 04 section 5)', () => {
  it('before the deadline (or no deadline) is never late', () => {
    expect(evaluateDeadline({ ...base, deadline: before })).toEqual({ allowed: true, late: false });
    expect(evaluateDeadline({ ...base, deadline: null, policy: 'REJECT' })).toEqual({
      allowed: true,
      late: false,
    });
  });
  it('REJECT blocks, ACCEPT_FLAGGED flags', () => {
    expect(evaluateDeadline({ ...base, deadline: after, policy: 'REJECT' })).toEqual({
      allowed: false,
      late: true,
    });
    expect(evaluateDeadline({ ...base, deadline: after })).toEqual({ allowed: true, late: true });
  });
  it('ACCEPT_UNTIL_SELECTION stops once a selection exists', () => {
    const p = 'ACCEPT_UNTIL_SELECTION' as const;
    expect(evaluateDeadline({ ...base, deadline: after, policy: p }).allowed).toBe(true);
    expect(
      evaluateDeadline({ ...base, deadline: after, policy: p, selectionStarted: true }).allowed,
    ).toBe(false);
  });
  it('quotes.late holders may enter what the policy rejects (still flagged late)', () => {
    expect(
      evaluateDeadline({ ...base, deadline: after, policy: 'REJECT', canOverride: true }),
    ).toEqual({ allowed: true, late: true });
  });
});

describe('revisions', () => {
  const v: QuoteValues = {
    ratePaise: 2_500_000,
    rate2Paise: null,
    qtyAvailable: 2,
    availability: 'NOW',
    availableAt: null,
    validTill: null,
    remarks: null,
    vehicleTypeId: null,
  };
  it('identical values make no revision', () => {
    expect(diffQuote(v, { ...v })).toEqual([]);
  });
  it('lists exactly the changed fields with old and new value', () => {
    const d = diffQuote(v, { ...v, ratePaise: 2_400_000, remarks: 'diesel extra' });
    expect(d.map((c) => c.field)).toEqual(['ratePaise', 'remarks']);
    expect(d[0]).toMatchObject({ from: 2_500_000, to: 2_400_000 });
  });
  it('dates compare by instant', () => {
    const a = { ...v, availableAt: new Date('2026-12-05T00:00:00Z') };
    expect(diffQuote(a, { ...a, availableAt: new Date('2026-12-05T00:00:00Z') })).toEqual([]);
  });
  it('two-part rate totals; quantity is capped at the requirement', () => {
    expect(totalPaise(2_000_000, 300_000)).toBe(2_300_000);
    expect(totalPaise(2_000_000, null)).toBe(2_000_000);
    expect(capQty(5, 2)).toEqual({ qty: 2, capped: true });
    expect(capQty(1, 2)).toEqual({ qty: 1, capped: false });
  });
});

describe('grid sorting', () => {
  const row = (status: string, total: number, isLate = false, t = 0) => ({
    status,
    isLate,
    totalPaise: total,
    receivedAt: new Date(t),
  });
  it('live quotes by rate, late after on-time, withdrawn and declined last; no auto-pick', () => {
    const rows = [
      row('WITHDRAWN', 100),
      row('SUBMITTED', 300),
      row('SUBMITTED', 100, true),
      row('SUBMITTED', 200),
      row('DECLINED', 0),
    ];
    rows.sort(compareRows);
    expect(rows.map((r) => `${r.status}:${r.totalPaise}:${r.isLate}`)).toEqual([
      'SUBMITTED:200:false',
      'SUBMITTED:300:false',
      'SUBMITTED:100:true',
      'WITHDRAWN:100:false',
      'DECLINED:0:false',
    ]);
  });
  it('only submitted and selected quotes count in the summary', () => {
    expect(['SUBMITTED', 'SELECTED', 'WITHDRAWN', 'DECLINED'].filter(isLiveForSummary)).toEqual([
      'SUBMITTED',
      'SELECTED',
    ]);
  });
});
