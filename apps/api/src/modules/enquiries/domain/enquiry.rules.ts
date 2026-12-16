import type { EnquiryDuration, EnquiryType } from '@prisma/client';
import { validateCargo, type CargoInput } from '../../../common/cargo/cargo-rules';
import type { RawFieldError } from '../../../common/exceptions/app.exception';

export const MAX_ENQUIRY_LINES = 20;
export const MAX_LINE_QTY = 99;
export const MONTHS_BY_DURATION: Partial<Record<EnquiryDuration, number>> = {
  M3: 3,
  M6: 6,
  M12: 12,
};

export interface LineInput extends Omit<CargoInput, 'weightT'> {
  qty: number;
  loadingAt?: Date | string | null;
  weightT?: number | null;
}

export interface EnquiryShape {
  type: EnquiryType;
  duration: EnquiryDuration;
  lines: LineInput[];
  contract?: { months?: number; monthlyQty?: number; startOn?: string } | null;
}

/**
 * Structural rules of M03 (US-01..05). Pure: returns field errors (empty = valid). Field error codes are looked up in
 * i18n under `errors.fields.<CODE>` (English and Hindi).
 */
export function validateEnquiryShape(e: EnquiryShape): RawFieldError[] {
  const errs: RawFieldError[] = [];
  const nonImmediate = e.duration !== 'IMMEDIATE';

  if ((e.type === 'SINGLE' || e.type === 'MULTIPLE') && nonImmediate) {
    errs.push({
      field: 'duration',
      code: 'DURATION_NEEDS_CONTRACT_OR_RFQ',
      params: { type: e.type },
    });
  }
  if (e.type === 'CONTRACT' && !nonImmediate) {
    errs.push({ field: 'duration', code: 'CONTRACT_NEEDS_DURATION' });
  }

  if (e.lines.length > MAX_ENQUIRY_LINES) {
    errs.push({ field: 'lines', code: 'TOO_MANY_LINES', params: { max: MAX_ENQUIRY_LINES } });
  }
  if ((e.type === 'SINGLE' || e.type === 'MULTIPLE') && e.lines.length === 0) {
    errs.push({ field: 'lines', code: 'REQUIRED' });
  }
  if (e.type === 'SINGLE') {
    if (e.lines.length > 1)
      errs.push({ field: 'lines', code: 'SINGLE_ONE_LINE', params: { suggest: 'MULTIPLE' } });
    if ((e.lines[0]?.qty ?? 1) > 1) {
      errs.push({
        field: 'lines.0.qty',
        code: 'SINGLE_QTY_TOO_HIGH',
        params: { suggest: 'MULTIPLE' },
      });
    }
  }
  e.lines.forEach((l, i) => {
    if (l.qty < 1 || l.qty > MAX_LINE_QTY) {
      errs.push({ field: `lines.${i}.qty`, code: 'MAX', params: { min: 1, max: MAX_LINE_QTY } });
    }
    if ((e.type === 'SINGLE' || e.type === 'MULTIPLE') && !l.loadingAt) {
      errs.push({ field: `lines.${i}.loadingAt`, code: 'REQUIRED' });
    }
    errs.push(...validateCargo(l, `lines.${i}.`));
  });

  if (e.type === 'CONTRACT') {
    const c = e.contract;
    const months = c?.months ?? MONTHS_BY_DURATION[e.duration];
    if (!months) errs.push({ field: 'contract.months', code: 'REQUIRED' });
    else if (months < 1 || months > 60) {
      errs.push({ field: 'contract.months', code: 'INVALID_RANGE', params: { min: 1, max: 60 } });
    }
    if (!c?.monthlyQty) errs.push({ field: 'contract.monthlyQty', code: 'REQUIRED' });
    if (!c?.startOn) errs.push({ field: 'contract.startOn', code: 'REQUIRED' });
  }
  return errs;
}

/** Months stored on the enquiry: explicit, else implied by the 3/6/12 duration. */
export function contractMonthsOf(duration: EnquiryDuration, months?: number): number | null {
  return months ?? MONTHS_BY_DURATION[duration] ?? null;
}

/** RFQ and CONTRACT go out with the customer's email or RFQ attached (US-M03-03.3, US-M03-04.1). */
export const needsAttachment = (type: EnquiryType): boolean =>
  type === 'RFQ' || type === 'CONTRACT';

/** What blocks posting (M03 US-01.4, US-03.3): returns field errors. */
export function validatePostable(
  e: {
    type: EnquiryType;
    lines: { loadingAt: Date | null }[];
    attachments: number;
    hasEmailSource: boolean;
  },
  now: Date,
): RawFieldError[] {
  const errs: RawFieldError[] = [];
  e.lines.forEach((l, i) => {
    if (!l.loadingAt && e.type !== 'RFQ' && e.type !== 'CONTRACT') {
      errs.push({ field: `lines.${i}.loadingAt`, code: 'REQUIRED' });
    } else if (l.loadingAt && l.loadingAt.getTime() <= now.getTime()) {
      errs.push({ field: `lines.${i}.loadingAt`, code: 'LOADING_TIME_PASSED' });
    }
  });
  if (needsAttachment(e.type) && e.attachments === 0 && !e.hasEmailSource) {
    errs.push({ field: 'attachmentFileIds', code: 'ATTACHMENT_REQUIRED' });
  }
  return errs;
}

/** Remaining vehicles of a line after earlier conversions (never negative). */
export function remainingQty(lineQty: number, converted: number): number {
  return Math.max(0, lineQty - converted);
}

/** The cargo part of an enquiry line as stored (Prisma Decimal or number, `null` = not set). */
export interface StoredCargo {
  loadType: string;
  cargoClass: string;
  weightT: { toString(): string } | number | null;
  cargoLengthFt: { toString(): string } | number | null;
  cargoWidthFt: { toString(): string } | number | null;
  cargoHeightFt: { toString(): string } | number | null;
}

interface CargoLine {
  loadType?: unknown;
  cargoClass?: unknown;
  weightT?: number | null;
  cargoLengthFt?: number | null;
  cargoWidthFt?: number | null;
  cargoHeightFt?: number | null;
}

/**
 * An edit that leaves the cargo fields out keeps what the line already has: an older app or integration resending
 * `lines` must not turn a part-load / ODC line back into FTL / Standard (review of D-115).
 */
export function keepStoredCargo<L extends CargoLine>(l: L, stored: StoredCargo | undefined): L {
  if (!stored) return l;
  const n = (d: StoredCargo['weightT']) => (d === null ? undefined : Number(d));
  const out = { ...l };
  if (out.loadType === undefined) out.loadType = stored.loadType;
  if (out.weightT === undefined && stored.weightT !== null) out.weightT = n(stored.weightT);
  if (out.cargoClass === undefined) {
    out.cargoClass = stored.cargoClass;
    out.cargoLengthFt ??= n(stored.cargoLengthFt);
    out.cargoWidthFt ??= n(stored.cargoWidthFt);
    out.cargoHeightFt ??= n(stored.cargoHeightFt);
  }
  return out;
}
