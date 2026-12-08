/**
 * App adoption (US-M13-13 criteria 3 and 4). Defined from device registrations of the partner app:
 *  - has app: a broker with at least one contact whose user has a registered, not revoked device of the `partner` app;
 *  - active in 30 days: that device was last seen (sign-in or token refresh) in the last 30 days;
 *  - phone-only: every other broker (no app, or an app not active in 30 days), the NONE / NOT_ACTIVE_30D of US-M06-13.
 * Brokers are active, approved vendors of type BROKER or BROKER_OWNER.
 */
export const ADOPTION_ACTIVE_DAYS = 30;
export type PhoneOnlyState = 'NO_APP' | 'INACTIVE_30D';

export interface AdoptionCounts {
  brokers: number;
  withApp: number;
  active30: number;
  phoneOnly: number;
  noApp: number;
  inactive30: number;
}

export function countsOf(r: {
  brokers: number;
  with_app: number;
  active30: number;
}): AdoptionCounts {
  const brokers = Number(r.brokers);
  const withApp = Number(r.with_app);
  const active30 = Number(r.active30);
  return {
    brokers,
    withApp,
    active30,
    phoneOnly: brokers - active30,
    noApp: brokers - withApp,
    inactive30: withApp - active30,
  };
}

export function stateOf(lastAppAt: Date | null): PhoneOnlyState {
  return lastAppAt ? 'INACTIVE_30D' : 'NO_APP';
}
