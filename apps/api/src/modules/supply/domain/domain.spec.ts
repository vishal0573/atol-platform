import { fleetStatusAt } from './fleet-availability';
import { isValidRegNo, normalizeRegNo } from './vehicle-reg';
import { nextVendorStatus } from './vendor-lifecycle';
import { hasConsent } from './consent';

describe('vehicle registration', () => {
  it('normalises case, spaces and hyphens', () => {
    expect(normalizeRegNo(' mh-04 ab 1234 ')).toBe('MH04AB1234');
  });
  it.each(['MH04AB1234', 'DL1CAB1234', 'KA011234', 'MH12A1234', '22BH1234AA'])(
    'accepts %s',
    (r) => {
      expect(isValidRegNo(r)).toBe(true);
    },
  );
  it.each(['', 'MH04AB123', '1234MH', 'MH04ABCD12345', 'M04AB1234'])('rejects %s', (r) => {
    expect(isValidRegNo(r)).toBe(false);
  });
});

describe('own fleet availability windows', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  const d = (s: string) => new Date(s);
  it('uses the current status for now', () => {
    expect(fleetStatusAt('ON_TRIP', [], now, now)).toBe('ON_TRIP');
  });
  it('with no window the current status holds, also for future dates', () => {
    expect(fleetStatusAt('ON_TRIP', [], d('2026-12-10'), now)).toBe('ON_TRIP');
  });
  it('a bounded window applies inside and not outside', () => {
    const logs = [
      { status: 'MAINTENANCE' as const, fromAt: d('2026-12-05'), toAt: d('2026-12-07') },
    ];
    expect(fleetStatusAt('AVAILABLE', logs, d('2026-12-06'), now)).toBe('MAINTENANCE');
    expect(fleetStatusAt('AVAILABLE', logs, d('2026-12-07'), now)).toBe('AVAILABLE');
    expect(fleetStatusAt('AVAILABLE', logs, d('2026-12-04'), now)).toBe('AVAILABLE');
  });
  it('an open window holds into the future', () => {
    const logs = [{ status: 'ON_TRIP' as const, fromAt: d('2026-12-02'), toAt: null }];
    expect(fleetStatusAt('ON_TRIP', logs, d('2026-12-20'), now)).toBe('ON_TRIP');
  });
  it('latest fromAt wins among overlapping windows; ties by created time', () => {
    const logs = [
      {
        status: 'MAINTENANCE' as const,
        fromAt: d('2026-12-01'),
        toAt: null,
        createdAt: d('2026-12-01'),
      },
      {
        status: 'AVAILABLE' as const,
        fromAt: d('2026-12-03'),
        toAt: null,
        createdAt: d('2026-12-03'),
      },
    ];
    expect(fleetStatusAt('AVAILABLE', logs, d('2026-12-05'), now)).toBe('AVAILABLE');
    const tie = [
      {
        status: 'MAINTENANCE' as const,
        fromAt: d('2026-12-01'),
        toAt: null,
        createdAt: d('2026-12-01T01:00Z'),
      },
      {
        status: 'ON_TRIP' as const,
        fromAt: d('2026-12-01'),
        toAt: null,
        createdAt: d('2026-12-01T02:00Z'),
      },
    ];
    expect(fleetStatusAt('AVAILABLE', tie, d('2026-12-02'), now)).toBe('ON_TRIP');
  });
});

describe('vendor lifecycle', () => {
  it('allows the defined transitions only', () => {
    expect(nextVendorStatus('PENDING_APPROVAL', 'approve')).toBe('ACTIVE');
    expect(nextVendorStatus('PENDING_APPROVAL', 'reject')).toBe('INACTIVE');
    expect(nextVendorStatus('ACTIVE', 'suspend')).toBe('SUSPENDED');
    expect(nextVendorStatus('SUSPENDED', 'reactivate')).toBe('ACTIVE');
    expect(nextVendorStatus('INACTIVE', 'reactivate')).toBe('ACTIVE');
    expect(nextVendorStatus('ACTIVE', 'approve')).toBeNull();
    expect(nextVendorStatus('BLACKLISTED', 'reactivate')).toBeNull();
    expect(nextVendorStatus('SUSPENDED', 'suspend')).toBeNull();
  });
});

describe('consent', () => {
  it('needs an opt-in not followed by an opt-out', () => {
    expect(hasConsent({ waOptInAt: null, waOptOutAt: null })).toBe(false);
    expect(hasConsent({ waOptInAt: d('2026-01-01'), waOptOutAt: null })).toBe(true);
    expect(hasConsent({ waOptInAt: d('2026-01-01'), waOptOutAt: d('2026-02-01') })).toBe(false);
    expect(hasConsent({ waOptInAt: d('2026-03-01'), waOptOutAt: d('2026-02-01') })).toBe(true);
  });
  function d(s: string) {
    return new Date(s);
  }
});
