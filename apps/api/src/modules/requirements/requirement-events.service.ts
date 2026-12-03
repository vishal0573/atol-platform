import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

export interface RequirementEvent {
  kind: 'enquiry' | 'placement';
  id: string;
  number: string;
  status: string;
  version: number;
  branchId: string;
  /** Vendors may only be told about requirements that were sent to them. */
  vendorVisible?: boolean;
}

/** Socket hints for web/mobile (doc 03 section 7). REST stays the source of truth; payloads carry no money. */
@Injectable()
export class RequirementEvents {
  constructor(
    private readonly realtime: RealtimeService,
    private readonly prisma: PrismaService,
  ) {}

  async emit(
    event: 'requirement.created' | 'requirement.updated' | 'requirement.status',
    e: RequirementEvent,
  ) {
    const payload = {
      kind: e.kind,
      id: e.id,
      number: e.number,
      status: e.status,
      version: e.version,
    };
    try {
      const where = e.kind === 'enquiry' ? { enquiryId: e.id } : { placementId: e.id };
      const rows = await this.prisma.requirementRecipient.findMany({
        where: { ...where, deliveryStatus: { not: 'SUPPRESSED' } },
        select: { kind: true, branchId: true, vendorId: true },
      });
      const branches = new Set<string>([e.branchId]);
      for (const r of rows) if (r.kind === 'BRANCH' && r.branchId) branches.add(r.branchId);
      for (const b of branches) this.realtime.toBranch(b, event, payload);
      this.realtime.toRequirement(e.kind, e.id, event, payload);
      if (e.vendorVisible) {
        for (const r of rows) if (r.vendorId) this.realtime.toVendor(r.vendorId, event, payload);
      }
    } catch {
      /* sockets are hints only */
    }
  }

  toUser(userId: string, event: string, payload: unknown): void {
    this.realtime.toUser(userId, event, payload);
  }

  /**
   * `allocation.updated`: the requirement room (staff, and every recipient vendor's socket) gets a generic "changed"
   * hint only, so one vendor never learns another vendor's line numbers or statuses; the line vendor gets its own detail.
   */
  allocation(placementId: string, lineNo: number, status: string, vendorId?: string | null): void {
    this.realtime.toRequirement('placement', placementId, 'allocation.updated', { placementId });
    if (vendorId) {
      this.realtime.toVendor(vendorId, 'allocation.updated', { placementId, lineNo, status });
    }
  }

  /**
   * Quote hints (doc 03 s7). Staff (requirement room, vendor sockets excluded) get ids and revision only, no rates;
   * the quoting vendor gets its own event, so a vendor never learns about another vendor's quote.
   */
  async quote(
    kind: 'enquiry' | 'placement',
    requirementId: string,
    event:
      | 'quote.created'
      | 'quote.revised'
      | 'quote.withdrawn'
      | 'quote.declined'
      | 'quote.selected'
      | 'quote.status',
    q: { quoteId: string; vendorId: string; revisionNo: number; status: string },
  ): Promise<void> {
    try {
      const where =
        kind === 'enquiry' ? { enquiryId: requirementId } : { placementId: requirementId };
      const rows = await this.prisma.requirementRecipient.findMany({
        where: { ...where, vendorId: { not: null } },
        select: { vendorId: true },
      });
      const vendorIds = rows.map((r) => r.vendorId as string);
      const base = {
        quoteId: q.quoteId,
        requirementKind: kind,
        requirementId,
        revisionNo: q.revisionNo,
        status: q.status,
      };
      this.realtime.toRequirementExceptVendors(kind, requirementId, vendorIds, event, base);
      this.realtime.toVendor(q.vendorId, event, base);
    } catch {
      /* sockets are hints only */
    }
  }
}
