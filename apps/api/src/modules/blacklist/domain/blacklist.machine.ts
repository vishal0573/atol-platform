import type { BlacklistStatus } from '@prisma/client';
import { StateMachine } from '../../requirements/domain/transitions';

export type BlacklistAction =
  | 'approve'
  | 'reject'
  | 'activate'
  | 'request_reinstatement'
  | 'reinstate'
  | 'reject_reinstatement'
  | 'expire';

/** Blacklist entry machine (docs/product/04 section 1.9). `approve` is ACTIVE now or APPROVED_SCHEDULED for a future date. */
export const BLACKLIST_MACHINE = new StateMachine<BlacklistStatus, BlacklistAction>(
  'BlacklistEntry',
  {
    REQUESTED: { approve: ['ACTIVE', 'APPROVED_SCHEDULED'], reject: 'REJECTED' },
    APPROVED_SCHEDULED: { activate: 'ACTIVE' },
    ACTIVE: { request_reinstatement: 'REINSTATEMENT_REQUESTED', expire: 'EXPIRED' },
    REINSTATEMENT_REQUESTED: {
      reinstate: 'REINSTATED',
      reject_reinstatement: 'ACTIVE',
      expire: 'EXPIRED',
    },
    REJECTED: {},
    REINSTATED: {},
    EXPIRED: {},
  },
);

/** Statuses that block the entity (a pending reinstatement still blocks). */
export const BLOCKING: readonly BlacklistStatus[] = ['ACTIVE', 'REINSTATEMENT_REQUESTED'];
/** A new request is refused while any of these exists for the same entity (US-M11-01 AC3). */
export const OPEN_ENTRY: readonly BlacklistStatus[] = [
  'REQUESTED',
  'APPROVED_SCHEDULED',
  'ACTIVE',
  'REINSTATEMENT_REQUESTED',
];
/** Longest suspension (US-M11-07, Assumed). */
export const MAX_SUSPENSION_DAYS = 180;
