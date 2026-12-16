import { Injectable } from '@nestjs/common';
import { LoadType, Prisma } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { fieldError } from '../requirements/guards';
import {
  QUOTABLE_ENQUIRY,
  QUOTABLE_PLACEMENT,
  SELECTION_STARTED_PLACEMENT,
} from './domain/quote.rules';

/** The requirement (enquiry line or placement) a quote is against, flattened for the quote rules. */
export interface QuoteTarget {
  kind: 'enquiry' | 'placement';
  id: string;
  number: string;
  status: string;
  branchId: string;
  ownerId: string;
  /** Quote deadline; falls back to the placement deadline, `null` = open ended. */
  deadline: Date | null;
  selectionStarted: boolean;
  /** Vehicles needed on this line / placement. */
  qtyRequired: number;
  routeId: string;
  vehicleTypeId: string;
  /** FTL or part load, from the placement / enquiry line (last placed rate is compared per load type). */
  loadType: LoadType;
  /** Enquiry line the quote belongs to (`null` for placements). */
  lineId: string | null;
  lineNo: number | null;
  clientRatePaise: number | null;
}

export interface TargetRef {
  placementId?: string | null;
  enquiryId?: string | null;
  enquiryLineId?: string | null;
}

/** Resolves and checks the requirement of a quote: exists, vendor-quotable type, open for quotes. No data scope here. */
@Injectable()
export class QuoteContext {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    ref: TargetRef,
    opts: { requireOpen?: boolean } = { requireOpen: true },
    db: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<QuoteTarget> {
    if (!!ref.placementId === !!ref.enquiryId) {
      throw fieldError(ref.placementId ? 'enquiryId' : 'placementId', 'REQUIRED');
    }
    if (ref.placementId) {
      const p = await db.placement.findFirst({ where: { id: ref.placementId, deletedAt: null } });
      if (!p) throw new AppException('NOT_FOUND');
      if (opts.requireOpen && !QUOTABLE_PLACEMENT.includes(p.status)) {
        throw new AppException('REQUIREMENT_CLOSED', { number: p.number, status: p.status });
      }
      return {
        kind: 'placement',
        id: p.id,
        number: p.number,
        status: p.status,
        branchId: p.branchId,
        ownerId: p.ownerId,
        deadline: p.quoteDeadlineAt ?? p.deadlineAt ?? null,
        selectionStarted: SELECTION_STARTED_PLACEMENT.includes(p.status),
        qtyRequired: p.qtyRequired,
        routeId: p.routeId,
        vehicleTypeId: p.vehicleTypeId,
        loadType: p.loadType,
        lineId: null,
        lineNo: null,
        clientRatePaise: p.clientRatePaise === null ? null : Number(p.clientRatePaise),
      };
    }
    const e = await db.enquiry.findFirst({
      where: { id: ref.enquiryId as string, deletedAt: null },
      include: { enquiryLines: { orderBy: { lineNo: 'asc' } } },
    });
    if (!e) throw new AppException('NOT_FOUND');
    // RFQ and contract enquiries stay with ATOL's own branches (R-07): vendors never quote on them
    if (!['SINGLE', 'MULTIPLE'].includes(e.type) || e.duration !== 'IMMEDIATE') {
      throw new AppException('BROKERS_NOT_ALLOWED_FOR_TYPE', { type: e.type });
    }
    if (opts.requireOpen && !QUOTABLE_ENQUIRY.includes(e.status)) {
      throw new AppException('REQUIREMENT_CLOSED', { number: e.number, status: e.status });
    }
    let line = ref.enquiryLineId
      ? e.enquiryLines.find((l) => l.id === ref.enquiryLineId)
      : undefined;
    if (ref.enquiryLineId && !line) throw fieldError('enquiryLineId', 'REF_NOT_FOUND');
    if (!line) {
      if (e.enquiryLines.length !== 1) throw fieldError('enquiryLineId', 'REQUIRED');
      line = e.enquiryLines[0];
    }
    const l = line as (typeof e.enquiryLines)[number];
    return {
      kind: 'enquiry',
      id: e.id,
      number: e.number,
      status: e.status,
      branchId: e.branchId,
      ownerId: e.ownerId,
      deadline: e.quoteDeadlineAt ?? null,
      selectionStarted: false,
      qtyRequired: l.qty,
      routeId: l.routeId,
      vehicleTypeId: l.vehicleTypeId,
      loadType: l.loadType,
      lineId: l.id,
      lineNo: l.lineNo,
      clientRatePaise: l.targetRatePaise === null ? null : Number(l.targetRatePaise),
    };
  }

  /** The quote's own target, without the open-for-quotes check (reads and withdraw/select paths). */
  fromQuote(
    q: { placementId: string | null; enquiryId: string | null; enquiryLineId: string | null },
    opts?: { requireOpen?: boolean },
    db?: PrismaService | Prisma.TransactionClient,
  ): Promise<QuoteTarget> {
    return this.resolve(
      { placementId: q.placementId, enquiryId: q.enquiryId, enquiryLineId: q.enquiryLineId },
      opts ?? { requireOpen: false },
      db,
    );
  }
}
