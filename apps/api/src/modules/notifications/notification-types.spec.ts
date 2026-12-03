import { isMutableType, NOTIFICATION_TYPES } from './notification-types';

describe('notification types', () => {
  it('only the non-critical catalogue events can be muted', () => {
    expect(isMutableType('quote.received')).toBe(true);
    expect(isMutableType('wa.message_assigned')).toBe(true);
    expect(isMutableType('escalation.raised')).toBe(false);
    expect(isMutableType('requirement.posted')).toBe(false);
    expect(isMutableType('unknown.type')).toBe(false);
    expect(Object.keys(NOTIFICATION_TYPES).length).toBeGreaterThan(10);
  });
});
