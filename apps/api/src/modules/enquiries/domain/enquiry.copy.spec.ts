import { copyFields, CopySource } from './enquiry.copy';

const src: CopySource & Record<string, unknown> = {
  type: 'MULTIPLE',
  duration: 'IMMEDIATE',
  priority: 'URGENT',
  clientId: 'c1',
  clientContactId: 'cc1',
  branchId: 'b1',
  contractMonths: null,
  contractMonthlyQty: null,
  remarks: 'Handle with care',
  internalRemarks: 'VIP',
  // fields that must never travel
  number: 'ENQ-2027-0001',
  status: 'POSTED',
  postedAt: new Date(),
  quoteDeadlineAt: new Date(),
  contractStartOn: new Date(),
  sourceEmailThreadId: 'thread-1',
  enquiryLines: [
    {
      lineNo: 1,
      routeId: 'r1',
      vehicleTypeId: 'v1',
      qty: 3,
      material: 'Steel',
      weightT: 12,
      specialNeeds: 'Tarpaulin',
      stops: null,
      targetRatePaise: 5_000_000,
      loadingAt: new Date(),
    },
  ] as never,
};

describe('copy field rules (M03 US-09.1)', () => {
  it('keeps the business fields', () => {
    const f = copyFields(src, true);
    expect(f.header).toMatchObject({
      type: 'MULTIPLE',
      priority: 'URGENT',
      clientId: 'c1',
      clientContactId: 'cc1',
      branchId: 'b1',
      remarks: 'Handle with care',
    });
    expect(f.lines[0]).toMatchObject({
      routeId: 'r1',
      vehicleTypeId: 'v1',
      qty: 3,
      material: 'Steel',
    });
  });
  it('drops number, status, every date, quotes and the email link', () => {
    const f = copyFields(src, true);
    const all = JSON.stringify({ h: Object.keys(f.header), l: Object.keys(f.lines[0] as object) });
    for (const k of [
      'number',
      'status',
      'postedAt',
      'quoteDeadlineAt',
      'contractStartOn',
      'sourceEmailThreadId',
      'loadingAt',
      'quotes',
    ])
      expect(all).not.toContain(`"${k}"`);
  });
  it('copies the target rate only for a caller who may see it', () => {
    expect(copyFields(src, true).lines[0]?.targetRatePaise).toBe(5_000_000);
    expect(copyFields(src, false).lines[0]?.targetRatePaise).toBeNull();
  });
});
