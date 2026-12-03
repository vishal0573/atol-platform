import type { EnquiryStatus } from '@prisma/client';
import { StateMachine } from '../../requirements/domain/transitions';

export type EnquiryAction =
  | 'schedule'
  | 'post'
  | 'scheduled_post'
  | 'unschedule'
  | 'first_quote'
  | 'pause'
  | 'resume'
  | 'review'
  | 'mark_rate_sent'
  | 'rate_overdue'
  | 'convert'
  | 'close_won'
  | 'close_lost'
  | 'close_no_response'
  | 'reopen'
  | 'expire'
  | 'cancel';

/**
 * Enquiry status machine (docs/product/04 section 1.1). One deliberate addition: `CONVERTED --convert--> CONVERTED`
 * so the remaining vehicles of a partly converted enquiry can be converted again (M03 US-14.2, Q-04).
 */
export const ENQUIRY_MACHINE = new StateMachine<EnquiryStatus, EnquiryAction>('Enquiry', {
  DRAFT: { schedule: 'SCHEDULED', post: 'POSTED', cancel: 'CANCELLED' },
  SCHEDULED: { scheduled_post: 'POSTED', unschedule: 'DRAFT', cancel: 'CANCELLED' },
  POSTED: {
    first_quote: 'QUOTING',
    pause: 'PAUSED',
    review: 'UNDER_EVALUATION',
    expire: 'EXPIRED',
    cancel: 'CANCELLED',
  },
  QUOTING: {
    pause: 'PAUSED',
    review: 'UNDER_EVALUATION',
    mark_rate_sent: 'RATE_SENT_TO_CLIENT',
    rate_overdue: 'RATE_NOT_UPDATED',
    cancel: 'CANCELLED',
  },
  PAUSED: { resume: ['POSTED', 'QUOTING'], cancel: 'CANCELLED' },
  UNDER_EVALUATION: {
    mark_rate_sent: 'RATE_SENT_TO_CLIENT',
    rate_overdue: 'RATE_NOT_UPDATED',
    convert: 'CONVERTED',
    close_no_response: 'CLOSED_NO_RESPONSE',
  },
  RATE_SENT_TO_CLIENT: {
    convert: 'CONVERTED',
    close_won: 'CLOSED_WON',
    close_lost: 'CLOSED_LOST',
  },
  RATE_NOT_UPDATED: { mark_rate_sent: 'RATE_SENT_TO_CLIENT', close_lost: 'CLOSED_LOST' },
  CONVERTED: { convert: 'CONVERTED' },
  CLOSED_WON: {},
  CLOSED_LOST: { reopen: 'UNDER_EVALUATION' },
  CLOSED_NO_RESPONSE: { reopen: 'UNDER_EVALUATION' },
  EXPIRED: { reopen: 'UNDER_EVALUATION' },
  CANCELLED: {},
});

/** Statuses in which the requirement is still being worked (clocks running or waiting). */
export const OPEN_STATUSES: readonly EnquiryStatus[] = [
  'POSTED',
  'QUOTING',
  'PAUSED',
  'UNDER_EVALUATION',
  'RATE_SENT_TO_CLIENT',
  'RATE_NOT_UPDATED',
];

/** Content may be edited (with a new version once posted) only in these statuses; closed ones accept remarks only. */
export const EDITABLE_STATUSES: readonly EnquiryStatus[] = [
  'DRAFT',
  'SCHEDULED',
  'POSTED',
  'QUOTING',
  'PAUSED',
  'UNDER_EVALUATION',
];

/** Duplicate check ignores cancelled and expired enquiries (M03 US-09). */
export const DUPLICATE_EXCLUDED: readonly EnquiryStatus[] = ['CANCELLED', 'EXPIRED', 'DRAFT'];
