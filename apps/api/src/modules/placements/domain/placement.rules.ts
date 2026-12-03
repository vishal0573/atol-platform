import type { RawFieldError } from '../../../common/exceptions/app.exception';

export const PLACEMENT_DEADLINE_BEFORE_REPORTING_MIN = 60;

/** Default placement deadline: reporting time minus one hour (M04 US-11, Assumed). */
export function defaultPlacementDeadline(loadingAt: Date): Date {
  return new Date(loadingAt.getTime() - PLACEMENT_DEADLINE_BEFORE_REPORTING_MIN * 60_000);
}

/** Deadline relationships (M04 US-11.3, doc 03 section 4). Pure. */
export function validatePlacementTimes(
  t: { loadingAt: Date; quoteDeadlineAt?: Date | null; deadlineAt: Date },
  now: Date,
  atPost: boolean,
): RawFieldError[] {
  const errs: RawFieldError[] = [];
  if (atPost && t.loadingAt <= now) errs.push({ field: 'loadingAt', code: 'LOADING_TIME_PASSED' });
  if (t.quoteDeadlineAt && t.quoteDeadlineAt > t.deadlineAt) {
    errs.push({ field: 'quoteDeadlineAt', code: 'QUOTE_AFTER_DEADLINE' });
  }
  if (atPost && t.quoteDeadlineAt && t.quoteDeadlineAt <= now) {
    errs.push({ field: 'quoteDeadlineAt', code: 'DEADLINE_IN_PAST' });
  }
  return errs;
}

/** Warning only: vehicles are due before quotes close (M04 US-01.3). */
export function reportingBeforeQuoteDeadline(loadingAt: Date, quoteDeadlineAt: Date): boolean {
  return loadingAt < quoteDeadlineAt;
}
