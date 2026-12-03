import { EnquiryStatus, EnquiryType, PlacementStatus, Prisma, QuoteStatus } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { addDays, dayStart } from '../analytics/domain/period';
import type { EnquiryStage, PlacementStage, RegisterQueryDto } from './dto/registers.dto';

export type RegisterFilter = Partial<Omit<RegisterQueryDto, 'page' | 'pageSize' | 'sort'>>;

const csv = (v?: string): string[] =>
  v
    ? v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

/** Created date range as `[from 00:00 IST, day after to 00:00 IST)`. */
export function createdRange(f: { from?: string; to?: string }): Prisma.DateTimeFilter | undefined {
  if (!f.from && !f.to) return undefined;
  return {
    ...(f.from ? { gte: dayStart(f.from) } : {}),
    ...(f.to ? { lt: dayStart(addDays(f.to, 1)) } : {}),
  };
}

/**
 * The funnel stage predicates. They are the register-side twin of the SQL in `v_funnel_enquiry_daily` /
 * `v_funnel_placement_daily` (migration 20261204200000): a funnel figure and the list behind it must agree (US-M13-09).
 */
export const ENQUIRY_STAGE_WHERE: Record<EnquiryStage, Prisma.EnquiryWhereInput> = {
  received: {},
  goodRate: { firstQuoteAt: { not: null } },
  rateSentInTime: { rateSentAt: { not: null }, rateSentLate: false },
  rateSentLate: { rateSentLate: true },
  rateNotUpdated: {
    OR: [
      { status: 'RATE_NOT_UPDATED' },
      { status: 'CLOSED_LOST', reason: { is: { type: 'LOST', code: 'RATE_NOT_UPDATED' } } },
    ],
  },
  converted: { status: 'CONVERTED' },
  closedWon: { status: 'CLOSED_WON' },
  closedLost: { status: 'CLOSED_LOST' },
  noResponse: { status: 'CLOSED_NO_RESPONSE' },
  cancelled: { status: 'CANCELLED' },
};

export const PLACEMENT_STAGE_WHERE: Record<PlacementStage, Prisma.PlacementWhereInput> = {
  requested: { status: { notIn: ['DRAFT', 'CANCELLED'] } },
  placed: { status: { in: ['FULLY_PLACED', 'COMPLETED'] } },
  partial: { status: 'PARTIALLY_PLACED' },
  failed: { status: 'FAILED' },
  cancelled: { status: 'CANCELLED' },
  open: { status: { in: ['POSTED', 'QUOTES_RECEIVED', 'VENDOR_SELECTED'] } },
};

/** Enquiries that left DRAFT / SCHEDULED: what the funnel calls "received". */
export const RECEIVED_WHERE: Prisma.EnquiryWhereInput = {
  status: { notIn: ['DRAFT', 'SCHEDULED'] },
};

function badStage(stage: string): never {
  throw new AppException('VALIDATION_FAILED', undefined, {
    errors: [{ field: 'stage', code: 'ENUM', params: { values: stage } }],
  });
}

/**
 * Where for the enquiry-based registers. Other people's drafts stay private (D-30); `viewerEmployeeId` keeps the viewer's
 * own. The data scope is added by the caller (`ScopeService.scoped`).
 */
export function enquiryWhere(
  f: RegisterFilter,
  viewerEmployeeId?: string,
): Prisma.EnquiryWhereInput {
  const and: Prisma.EnquiryWhereInput[] = [{ deletedAt: null }];
  and.push({
    OR: [
      { status: { notIn: ['DRAFT', 'SCHEDULED'] } },
      ...(viewerEmployeeId ? [{ ownerId: viewerEmployeeId }] : []),
    ],
  });
  const range = createdRange(f);
  if (range) and.push({ createdAt: range });
  if (f.status) and.push({ status: { in: csv(f.status) as EnquiryStatus[] } });
  if (f.type) and.push({ type: { in: csv(f.type) as EnquiryType[] } });
  if (f.excludeTypes) and.push({ type: { notIn: csv(f.excludeTypes) as EnquiryType[] } });
  if (f.outcome) and.push({ outcome: f.outcome });
  if (f.branchId) and.push({ branchId: f.branchId });
  if (f.regionId) and.push({ branch: { is: { regionId: f.regionId } } });
  if (f.zoneId) and.push({ branch: { is: { zoneId: f.zoneId } } });
  if (f.ownerId) and.push({ ownerId: f.ownerId });
  if (f.creatorId) and.push({ createdBy: f.creatorId });
  if (f.clientId) and.push({ clientId: f.clientId });
  if (f.reasonId) and.push({ reasonId: f.reasonId });
  if (f.reasonCode) and.push({ reason: { is: { code: f.reasonCode } } });
  if (f.routeId) and.push({ enquiryLines: { some: { routeId: f.routeId } } });
  if (f.vehicleTypeId) and.push({ enquiryLines: { some: { vehicleTypeId: f.vehicleTypeId } } });
  if (f.flagged !== undefined) {
    const flagged: Prisma.EnquiryWhereInput = {
      OR: [{ status: 'RATE_NOT_UPDATED' }, { rateSentLate: true }],
    };
    and.push(f.flagged ? flagged : { NOT: flagged });
  }
  if (f.stage) {
    const w = ENQUIRY_STAGE_WHERE[f.stage as EnquiryStage];
    if (!w) badStage(f.stage);
    and.push(RECEIVED_WHERE, w);
  }
  if (f.q) {
    and.push({
      OR: [
        { number: { contains: f.q, mode: 'insensitive' } },
        { client: { is: { name: { contains: f.q, mode: 'insensitive' } } } },
      ],
    });
  }
  return { AND: and };
}

export function placementWhere(
  f: RegisterFilter,
  viewerEmployeeId?: string,
): Prisma.PlacementWhereInput {
  const and: Prisma.PlacementWhereInput[] = [{ deletedAt: null }];
  and.push({
    OR: [
      { status: { not: 'DRAFT' } },
      ...(viewerEmployeeId ? [{ ownerId: viewerEmployeeId }] : []),
    ],
  });
  const range = createdRange(f);
  if (range) and.push({ createdAt: range });
  if (f.status) and.push({ status: { in: csv(f.status) as PlacementStatus[] } });
  if (f.branchId) and.push({ branchId: f.branchId });
  if (f.regionId) and.push({ branch: { is: { regionId: f.regionId } } });
  if (f.zoneId) and.push({ branch: { is: { zoneId: f.zoneId } } });
  if (f.ownerId) and.push({ ownerId: f.ownerId });
  if (f.creatorId) and.push({ createdBy: f.creatorId });
  if (f.clientId) and.push({ clientId: f.clientId });
  if (f.routeId) and.push({ routeId: f.routeId });
  if (f.vehicleTypeId) and.push({ vehicleTypeId: f.vehicleTypeId });
  if (f.reasonId) and.push({ reasonId: f.reasonId });
  if (f.reasonCode) and.push({ reason: { is: { code: f.reasonCode } } });
  if (f.overdue !== undefined) and.push({ overdue: f.overdue });
  if (f.vendorId) and.push({ placementAllocations: { some: { vendorId: f.vendorId } } });
  if (f.source)
    and.push({
      placementAllocations: {
        some: { source: f.source as never, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      },
    });
  if (f.stage) {
    const w = PLACEMENT_STAGE_WHERE[f.stage as PlacementStage];
    if (!w) badStage(f.stage);
    and.push(w);
  }
  if (f.q) {
    and.push({
      OR: [
        { number: { contains: f.q, mode: 'insensitive' } },
        { client: { is: { name: { contains: f.q, mode: 'insensitive' } } } },
      ],
    });
  }
  return { AND: and };
}

/** Failed and partial placements register (M13 US-M13-07.4): FAILED and PARTIALLY_PLACED. */
export function failedPlacementWhere(
  f: RegisterFilter,
  viewerEmployeeId?: string,
): Prisma.PlacementWhereInput {
  const base = placementWhere({ ...f, status: undefined, stage: undefined }, viewerEmployeeId);
  const wanted = f.status ? csv(f.status) : ['FAILED', 'PARTIALLY_PLACED'];
  return {
    AND: [
      base,
      {
        status: {
          in: wanted.filter((s) => ['FAILED', 'PARTIALLY_PLACED'].includes(s)) as PlacementStatus[],
        },
      },
    ],
  };
}

/**
 * Lost business register (US-M13-07.2): closed lost plus enquiries flagged RATE_NOT_UPDATED that are not closed yet (same
 * population as v_loss_monthly). Reason RATE_NOT_UPDATED is the funnel's loss stage, including the not yet closed ones.
 */
export function lostBusinessWhere(
  f: RegisterFilter,
  viewerEmployeeId?: string,
): Prisma.EnquiryWhereInput {
  const rnu = f.reasonCode === 'RATE_NOT_UPDATED';
  const base = enquiryWhere(
    { ...f, status: undefined, stage: undefined, reasonCode: rnu ? undefined : f.reasonCode },
    viewerEmployeeId,
  );
  return {
    AND: [
      base,
      rnu
        ? ENQUIRY_STAGE_WHERE.rateNotUpdated
        : { status: { in: ['CLOSED_LOST', 'RATE_NOT_UPDATED'] } },
    ],
  };
}

export function quoteWhere(f: RegisterFilter): Prisma.QuoteWhereInput {
  const and: Prisma.QuoteWhereInput[] = [];
  const range = f.from || f.to ? { receivedAt: createdRange(f) } : undefined;
  if (range) and.push(range);
  if (f.vendorId) and.push({ vendorId: f.vendorId });
  if (f.status) and.push({ status: { in: csv(f.status) as QuoteStatus[] } });
  if (f.source) and.push({ source: f.source as never });
  if (f.vehicleTypeId) and.push({ vehicleTypeId: f.vehicleTypeId });
  if (f.branchId)
    and.push({
      OR: [
        { enquiry: { is: { branchId: f.branchId } } },
        { placement: { is: { branchId: f.branchId } } },
      ],
    });
  if (f.clientId)
    and.push({
      OR: [
        { enquiry: { is: { clientId: f.clientId } } },
        { placement: { is: { clientId: f.clientId } } },
      ],
    });
  if (f.q)
    and.push({
      OR: [
        { enquiry: { is: { number: { contains: f.q, mode: 'insensitive' } } } },
        { placement: { is: { number: { contains: f.q, mode: 'insensitive' } } } },
      ],
    });
  return and.length ? { AND: and } : {};
}
