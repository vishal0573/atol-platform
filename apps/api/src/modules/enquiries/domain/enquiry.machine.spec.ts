import { AppException } from '../../../common/exceptions/app.exception';
import { ENQUIRY_MACHINE } from './enquiry.machine';
import { remainingQty, validateEnquiryShape, validatePostable } from './enquiry.rules';

describe('ENQUIRY_MACHINE', () => {
  it('walks the happy path', () => {
    expect(ENQUIRY_MACHINE.next('DRAFT', 'post')).toBe('POSTED');
    expect(ENQUIRY_MACHINE.next('POSTED', 'first_quote')).toBe('QUOTING');
    expect(ENQUIRY_MACHINE.next('QUOTING', 'mark_rate_sent')).toBe('RATE_SENT_TO_CLIENT');
    expect(ENQUIRY_MACHINE.next('RATE_SENT_TO_CLIENT', 'convert')).toBe('CONVERTED');
    expect(ENQUIRY_MACHINE.next('RATE_SENT_TO_CLIENT', 'close_won')).toBe('CLOSED_WON');
  });
  it('flags rate-not-updated and still allows sending the rate late', () => {
    expect(ENQUIRY_MACHINE.next('QUOTING', 'rate_overdue')).toBe('RATE_NOT_UPDATED');
    expect(ENQUIRY_MACHINE.next('RATE_NOT_UPDATED', 'mark_rate_sent')).toBe('RATE_SENT_TO_CLIENT');
    expect(ENQUIRY_MACHINE.next('RATE_NOT_UPDATED', 'close_lost')).toBe('CLOSED_LOST');
  });
  it('resume goes to POSTED or QUOTING only', () => {
    expect(ENQUIRY_MACHINE.next('PAUSED', 'resume', 'QUOTING')).toBe('QUOTING');
    expect(() => ENQUIRY_MACHINE.next('PAUSED', 'resume', 'CLOSED_WON')).toThrow(AppException);
  });
  it('rejects illegal moves with INVALID_STATE_TRANSITION', () => {
    for (const [from, action] of [
      ['DRAFT', 'convert'],
      ['CLOSED_WON', 'reopen'],
      ['CANCELLED', 'post'],
      ['POSTED', 'mark_rate_sent'],
    ] as const) {
      try {
        ENQUIRY_MACHINE.next(from, action);
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(AppException);
        expect((e as AppException).code).toBe('INVALID_STATE_TRANSITION');
      }
    }
  });
  it('reopens only closed-lost, no-response and expired', () => {
    for (const s of ['CLOSED_LOST', 'CLOSED_NO_RESPONSE', 'EXPIRED'] as const) {
      expect(ENQUIRY_MACHINE.next(s, 'reopen')).toBe('UNDER_EVALUATION');
    }
    expect(ENQUIRY_MACHINE.can('CLOSED_WON', 'reopen')).toBe(false);
  });
  it('allows converting the rest of a partly converted enquiry', () => {
    expect(ENQUIRY_MACHINE.next('CONVERTED', 'convert')).toBe('CONVERTED');
  });
});

describe('validateEnquiryShape', () => {
  const line = (qty = 1) => ({ qty, loadingAt: new Date() });
  it('accepts a single one-vehicle immediate enquiry', () => {
    expect(
      validateEnquiryShape({ type: 'SINGLE', duration: 'IMMEDIATE', lines: [line()] }),
    ).toEqual([]);
  });
  it('single allows one line of one vehicle', () => {
    const codes = validateEnquiryShape({
      type: 'SINGLE',
      duration: 'IMMEDIATE',
      lines: [line(2), line()],
    }).map((e) => e.code);
    expect(codes).toEqual(expect.arrayContaining(['SINGLE_ONE_LINE', 'SINGLE_QTY_TOO_HIGH']));
  });
  it('multiple allows up to 20 lines', () => {
    const lines = Array.from({ length: 21 }, () => line());
    expect(
      validateEnquiryShape({ type: 'MULTIPLE', duration: 'IMMEDIATE', lines }).map((e) => e.code),
    ).toContain('TOO_MANY_LINES');
  });
  it('a long duration needs RFQ or contract, and a contract needs a duration', () => {
    expect(
      validateEnquiryShape({ type: 'SINGLE', duration: 'M6', lines: [line()] }).map((e) => e.code),
    ).toContain('DURATION_NEEDS_CONTRACT_OR_RFQ');
    expect(
      validateEnquiryShape({ type: 'CONTRACT', duration: 'IMMEDIATE', lines: [] }).map(
        (e) => e.code,
      ),
    ).toContain('CONTRACT_NEEDS_DURATION');
  });
  it('contract needs monthly quantity and start date; months come from the duration', () => {
    const codes = validateEnquiryShape({ type: 'CONTRACT', duration: 'M6', lines: [] }).map(
      (e) => e.field,
    );
    expect(codes).toEqual(expect.arrayContaining(['contract.monthlyQty', 'contract.startOn']));
    expect(codes).not.toContain('contract.months');
  });
});

describe('validatePostable', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  it('blocks a loading time in the past', () => {
    const errs = validatePostable(
      {
        type: 'SINGLE',
        lines: [{ loadingAt: new Date('2026-12-07T09:00:00Z') }],
        attachments: 0,
        hasEmailSource: false,
      },
      now,
    );
    expect(errs.map((e) => e.code)).toEqual(['LOADING_TIME_PASSED']);
  });
  it('an RFQ needs an attachment or an email source', () => {
    const base = { type: 'RFQ' as const, lines: [], hasEmailSource: false };
    expect(validatePostable({ ...base, attachments: 0 }, now).map((e) => e.code)).toEqual([
      'ATTACHMENT_REQUIRED',
    ]);
    expect(validatePostable({ ...base, attachments: 1 }, now)).toEqual([]);
    expect(validatePostable({ ...base, attachments: 0, hasEmailSource: true }, now)).toEqual([]);
  });
  it('a CONTRACT needs an attachment too; SINGLE and MULTIPLE do not', () => {
    const base = { lines: [], hasEmailSource: false, attachments: 0 };
    expect(validatePostable({ ...base, type: 'CONTRACT' }, now).map((e) => e.code)).toEqual([
      'ATTACHMENT_REQUIRED',
    ]);
    expect(validatePostable({ ...base, type: 'CONTRACT', attachments: 2 }, now)).toEqual([]);
    expect(validatePostable({ ...base, type: 'SINGLE' }, now)).toEqual([]);
    expect(validatePostable({ ...base, type: 'MULTIPLE' }, now)).toEqual([]);
  });
  it('remainingQty never goes below zero', () => {
    expect(remainingQty(3, 1)).toBe(2);
    expect(remainingQty(3, 5)).toBe(0);
  });
});
