import { duplicateProbes, duplicateWindow, isDuplicate } from './enquiry.duplicates';

const at = (iso: string) => new Date(iso);
const line = (loadingAt: string | null, routeId = 'r1', vehicleTypeId = 'v1') => ({
  routeId,
  vehicleTypeId,
  loadingAt: loadingAt ? at(loadingAt) : null,
});
const probe = { clientId: 'c1', lines: [line('2027-01-10T08:00:00Z')] };
const other = (over: Partial<Parameters<typeof isDuplicate>[1]> = {}) => ({
  clientId: 'c1',
  status: 'POSTED' as const,
  lines: [line('2027-01-10T20:00:00Z')],
  ...over,
});

describe('duplicate matching (M03 US-09)', () => {
  it('the window is 12 hours either side', () => {
    const w = duplicateWindow(at('2027-01-10T12:00:00Z'));
    expect(w.gte.toISOString()).toBe('2027-01-10T00:00:00.000Z');
    expect(w.lte.toISOString()).toBe('2027-01-11T00:00:00.000Z');
  });
  it('same client, route, vehicle type and date is a duplicate', () => {
    expect(isDuplicate(probe, other())).toBe(true);
  });
  it('a different client, route, vehicle type or day is not', () => {
    expect(isDuplicate(probe, other({ clientId: 'c2' }))).toBe(false);
    expect(isDuplicate(probe, other({ lines: [line('2027-01-10T20:00:00Z', 'r2')] }))).toBe(false);
    expect(isDuplicate(probe, other({ lines: [line('2027-01-10T20:00:00Z', 'r1', 'v2')] }))).toBe(
      false,
    );
    expect(isDuplicate(probe, other({ lines: [line('2027-01-12T08:00:00Z')] }))).toBe(false);
  });
  it('cancelled, expired and draft enquiries are not duplicates', () => {
    for (const status of ['CANCELLED', 'EXPIRED', 'DRAFT'] as const)
      expect(isDuplicate(probe, other({ status }))).toBe(false);
    for (const status of ['POSTED', 'QUOTING', 'PAUSED', 'SCHEDULED'] as const)
      expect(isDuplicate(probe, other({ status }))).toBe(true);
  });
  it('any one matching line of several is enough', () => {
    const multi = {
      clientId: 'c1',
      lines: [line('2027-03-01T08:00:00Z', 'r9'), line('2027-01-10T09:00:00Z')],
    };
    expect(isDuplicate(multi, other())).toBe(true);
  });
  it('lines without a loading date never match, and identical probes collapse', () => {
    expect(
      isDuplicate({ clientId: 'c1', lines: [line(null)] }, other({ lines: [line(null)] })),
    ).toBe(false);
    expect(
      duplicateProbes([line('2027-01-10T08:00:00Z'), line('2027-01-10T08:00:00Z'), line(null)]),
    ).toHaveLength(1);
  });
});
