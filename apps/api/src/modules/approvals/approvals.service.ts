import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { toPage, type Page } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { fieldError } from '../requirements/guards';
import { approvalCapabilities, canDecideAnyApproval } from './approval-capability';
import { EnquiriesService } from '../enquiries/enquiries.service';
import { PlacementsService } from '../placements/placements.service';
import { QuotesService } from '../quotes/quotes.service';
import { ApprovalWorkflow } from './approval-workflow.service';
import type { ApprovalRequest, ApprovalType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BlacklistService } from '../blacklist/blacklist.service';
import { BlacklistListQueryDto } from '../blacklist/dto/blacklist.dto';
import { VendorsService } from '../supply/vendors.service';
import { VendorListQueryDto } from '../supply/dto/supply.dto';
import type { ApprovalDecisionDto, ApprovalListQueryDto } from './approvals.dto';
import { ChangeRequestService } from './change-requests/change-requests.service';

export type PendingApprovalType =
  | 'VENDOR_ONBOARD'
  | 'BLACKLIST'
  | 'BLACKLIST_LIFT'
  | 'DEADLINE_EXTENSION'
  | 'COSTLIER_SELECTION'
  | 'CHANGE_REQUEST';

export interface PendingApproval {
  /** `<type>:<entityId>`, stable list key. */
  key: string;
  type: PendingApprovalType;
  /** Id passed to the decision endpoint of the source module (vendor id or blacklist entry id). */
  entityId: string;
  title: string;
  /** SUSPENSION | BLACKLIST for blacklist items, the vendor type for onboarding. */
  subtype: string | null;
  requestedByName: string | null;
  requestedAt: string;
  /** Reason code label or free text of the request. */
  note: string | null;
  /** The decision endpoints (relative to /api/v1) and whether a reason is mandatory on reject. */
  approvePath: string;
  rejectPath: string;
  reasonRequiredOnReject: boolean;
  /** Type-specific facts for the decision (deadlines, variance); rates only for people who may see quote rates. */
  detail?: Record<string, unknown>;
}

const SOURCE_CAP = 100;
const DECIDABLE: ApprovalType[] = ['DEADLINE_EXTENSION', 'COSTLIER_SELECTION', 'CHANGE_REQUEST'];

/**
 * "Pending approvals in my scope" (US-M21-08). Aggregates the existing approval sources and reuses their services, so
 * scope filtering, approver-rank rules and the permission checks stay in one place. Decisions go through the source
 * endpoints (`POST /vendors/:id/approve|reject`, `POST /blacklist/:id/approve|reject|reinstate`).
 * Deadline-extension and costlier-selection requests are ApprovalRequest rows raised by the enquiry / placement /
 * quote services; they are decided through `POST /approvals/:id/approve|reject` (rank, self and scope rules here).
 */
/** The operation of an org / employee change request (`ZONE_CREATE`, ...), so the inbox can name it. */
function opOf(data: unknown): { op?: string } {
  const op = (data as { op?: unknown } | null | undefined)?.op;
  return typeof op === 'string' ? { op } : {};
}

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly vendors: VendorsService,
    private readonly blacklist: BlacklistService,
    private readonly prisma: PrismaService,
    private readonly enquiries: EnquiriesService,
    private readonly placements: PlacementsService,
    private readonly quotes: QuotesService,
    private readonly workflow: ApprovalWorkflow,
    private readonly changes: ChangeRequestService,
  ) {}

  async pending(q: ApprovalListQueryDto, user: AuthUser): Promise<Page<PendingApproval>> {
    const cap = approvalCapabilities(user);
    const canVendors = cap.vendors;
    const canBlacklist = cap.blacklist;
    const canExtension = cap.deadlineExtension;
    const canCostlier = cap.costlierSelection;
    if (!canDecideAnyApproval(user)) throw new AppException('FORBIDDEN');

    const items: PendingApproval[] = [];
    if (canVendors && (!q.type || q.type === 'VENDOR_ONBOARD'))
      items.push(...(await this.vendorItems(user)));
    if (canBlacklist && (!q.type || q.type === 'BLACKLIST' || q.type === 'BLACKLIST_LIFT')) {
      const all = await this.blacklistItems(user);
      items.push(...all.filter((i) => !q.type || i.type === q.type));
    }
    if (canExtension && (!q.type || q.type === 'DEADLINE_EXTENSION'))
      items.push(...(await this.requestItems('DEADLINE_EXTENSION', user)));
    if (canCostlier && (!q.type || q.type === 'COSTLIER_SELECTION'))
      items.push(...(await this.requestItems('COSTLIER_SELECTION', user)));
    if (cap.changeRequests && (!q.type || q.type === 'CHANGE_REQUEST'))
      items.push(...(await this.changeItems(user)));
    items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt) || a.key.localeCompare(b.key));
    const start = (q.page - 1) * q.pageSize;
    return toPage(items.slice(start, start + q.pageSize), items.length, q);
  }

  // ------------------------------------------------------------------ deadline extension / costlier selection

  /** The requirement behind a request, inside the viewer's scope; `null` when not visible (never an error). */
  private async requirementOf(
    r: ApprovalRequest,
    user: AuthUser,
  ): Promise<{ number: string; kind: 'ENQUIRY' | 'PLACEMENT'; branchId: string | null } | null> {
    const payload = (r.payload ?? {}) as Record<string, unknown>;
    try {
      const isQuote = r.type === 'COSTLIER_SELECTION';
      const kind = isQuote
        ? payload['requirementKind'] === 'placement'
          ? 'PLACEMENT'
          : 'ENQUIRY'
        : r.entityType === 'Placement'
          ? 'PLACEMENT'
          : 'ENQUIRY';
      const id = isQuote ? String(payload['requirementId']) : r.entityId;
      const row =
        kind === 'PLACEMENT'
          ? await this.placements.loadVisible(user, id)
          : await this.enquiries.loadVisible(user, id);
      return { number: row.number, kind, branchId: row.branchId };
    } catch {
      return null;
    }
  }

  private async requestItems(
    type: 'DEADLINE_EXTENSION' | 'COSTLIER_SELECTION',
    user: AuthUser,
  ): Promise<PendingApproval[]> {
    const rows = await this.prisma.approvalRequest.findMany({
      where: { type, status: 'PENDING' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: SOURCE_CAP * 3,
      include: { requestedBy: { select: { name: true } } },
    });
    const canRates = user.permissions.has('quotes.view_all');
    const out: PendingApproval[] = [];
    for (const r of rows) {
      if ((await this.workflow.check(user, type, r.requestedById)) !== 'OK') continue;
      const req = await this.requirementOf(r, user);
      if (!req) continue;
      const p = (r.payload ?? {}) as Record<string, unknown>;
      let title = req.number;
      let detail: Record<string, unknown>;
      if (type === 'COSTLIER_SELECTION') {
        const quote = await this.prisma.quote.findUnique({
          where: { id: r.entityId },
          select: { vendor: { select: { firm: true } } },
        });
        title = `${quote?.vendor.firm ?? '-'} / ${req.number}`;
        detail = {
          requirementNumber: req.number,
          variancePct: p['variancePct'],
          ...(canRates ? { totalPaise: p['totalPaise'], lowestPaise: p['lowestPaise'] } : {}),
        };
      } else {
        detail = {
          requirementNumber: req.number,
          requestedDeadlineAt: p['deadlineAt'] ?? p['quoteDeadlineAt'],
          previousDeadlineAt: p['previousDeadlineAt'],
          extraMin: p['extraMin'],
        };
      }
      out.push({
        key: `${type}:${r.id}`,
        type,
        entityId: r.id,
        title,
        subtype: req.kind,
        requestedByName: r.requestedBy.name,
        requestedAt: r.createdAt.toISOString(),
        note: r.reason,
        approvePath: `/approvals/${r.id}/approve`,
        rejectPath: `/approvals/${r.id}/reject`,
        reasonRequiredOnReject: type === 'COSTLIER_SELECTION',
        detail,
      });
      if (out.length >= SOURCE_CAP) break;
    }
    return out;
  }

  /**
   * Administrative change requests (G1): company-level, so no data scope; the deciders are the holders of
   * `access.approvals` (administrator, MD, Director) other than the requester. The diff is recomputed against the
   * current state so the approver never decides on a stale picture.
   */
  private async changeItems(user: AuthUser): Promise<PendingApproval[]> {
    // eligibility is part of the query, so the newest SOURCE_CAP rows are all ones this user may decide
    const eligible = this.workflow.changeRequestFilter(user);
    if (!eligible) return [];
    const rows = await this.prisma.approvalRequest.findMany({
      where: { ...eligible, status: 'PENDING' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: SOURCE_CAP,
      include: { requestedBy: { select: { name: true } } },
    });
    const out: PendingApproval[] = [];
    for (const r of rows) {
      const d = await this.changes.describe(r);
      if (!d) continue;
      out.push({
        key: `CHANGE_REQUEST:${r.id}`,
        type: 'CHANGE_REQUEST',
        entityId: r.id,
        title: d.label,
        subtype: d.kind,
        requestedByName: r.requestedBy.name,
        requestedAt: r.createdAt.toISOString(),
        note: r.reason,
        approvePath: `/approvals/${r.id}/approve`,
        rejectPath: `/approvals/${r.id}/reject`,
        reasonRequiredOnReject: true,
        detail: {
          kind: d.kind,
          ...opOf(this.changes.payloadOf(r)?.data),
          diff: d.diff,
          ...(d.stale ? { stale: d.stale } : {}),
        },
      });
    }
    return out;
  }

  private async loadPending(id: string, user: AuthUser) {
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    const r = await this.prisma.approvalRequest.findFirst({
      where: { id, type: { in: DECIDABLE } },
    });
    // not visible in the caller's scope = 404, same as an unknown id (change requests are company-level)
    if (!r || (r.type !== 'CHANGE_REQUEST' && !(await this.requirementOf(r, user))))
      throw new AppException('NOT_FOUND');
    if (r.status !== 'PENDING')
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'ApprovalRequest',
        from: r.status,
        action: 'decide',
      });
    return r;
  }

  async approve(id: string, dto: ApprovalDecisionDto, user: AuthUser) {
    const r = await this.loadPending(id, user);
    const approver = this.workflow.employeeOf(user);
    await this.workflow.assertMayDecide(user, r.type, r.requestedById);
    if (r.type === 'CHANGE_REQUEST') {
      const applied = await this.changes.approve(r, user, approver);
      // a retry after a failed close finishes the original claimer's decision (the change is already in place)
      await this.prisma.$transaction((tx) =>
        this.workflow.close(tx, r, applied.deciderId, 'APPROVED', dto.note, null),
      );
      await this.workflow.tellRequester(r, 'APPROVED', applied.label);
      return { id: r.id, status: 'APPROVED' as const };
    }
    const req = (await this.requirementOf(r, user))!;
    const p = (r.payload ?? {}) as Record<string, unknown>;
    if (r.type === 'DEADLINE_EXTENSION') {
      if (r.entityType === 'Placement')
        await this.placements.extendApproved(
          r.entityId,
          p as { deadlineAt?: string; quoteDeadlineAt?: string | null },
          user,
          r.reason ?? undefined,
          r.id,
        );
      else
        await this.enquiries.extendApproved(
          r.entityId,
          String(p['quoteDeadlineAt']),
          user,
          r.reason ?? undefined,
          r.id,
        );
    } else {
      await this.quotes.select(
        r.entityId,
        {
          qty: (p['qty'] as number | null) ?? undefined,
          reasonCodeId: (p['reasonCodeId'] as string | null) ?? undefined,
          remarks: r.reason ?? undefined,
        },
        user,
        r.id,
      );
    }
    await this.prisma.$transaction((tx) =>
      this.workflow.close(tx, r, approver, 'APPROVED', dto.note, req.branchId),
    );
    await this.workflow.tellRequester(r, 'APPROVED', req.number);
    return { id: r.id, status: 'APPROVED' as const };
  }

  async reject(id: string, dto: ApprovalDecisionDto, user: AuthUser) {
    const r = await this.loadPending(id, user);
    const approver = this.workflow.employeeOf(user);
    await this.workflow.assertMayDecide(user, r.type, r.requestedById);
    const note = dto.note?.trim();
    if (
      (r.type === 'COSTLIER_SELECTION' || r.type === 'CHANGE_REQUEST') &&
      (!note || note.length < 5)
    )
      throw fieldError('note', 'REASON_REQUIRED');
    if (r.type === 'CHANGE_REQUEST') {
      await this.changes.claim(r.id, approver);
      await this.prisma.$transaction((tx) =>
        this.workflow.close(tx, r, approver, 'REJECTED', note, null),
      );
      await this.workflow.tellRequester(r, 'REJECTED', this.changes.payloadOf(r)?.label ?? '-');
      return { id: r.id, status: 'REJECTED' as const };
    }
    const req = (await this.requirementOf(r, user))!;
    await this.prisma.$transaction((tx) =>
      this.workflow.close(tx, r, approver, 'REJECTED', note, req.branchId),
    );
    await this.workflow.tellRequester(r, 'REJECTED', req.number);
    return { id: r.id, status: 'REJECTED' as const };
  }

  /** The requester withdraws their own open request. */
  async cancel(id: string, user: AuthUser) {
    if (user.type !== 'STAFF' || !user.employeeId) throw new AppException('FORBIDDEN');
    const r = await this.prisma.approvalRequest.findFirst({
      where: {
        id,
        requestedById: user.employeeId,
        type: { in: DECIDABLE },
      },
    });
    if (!r) throw new AppException('NOT_FOUND');
    if (r.status !== 'PENDING')
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'ApprovalRequest',
        from: r.status,
        action: 'cancel',
      });
    await this.prisma.$transaction((tx) =>
      this.workflow.close(tx, r, user.employeeId as string, 'CANCELLED', undefined, null),
    );
    return { id: r.id, status: 'CANCELLED' as const };
  }

  /** My own deadline-extension / costlier-selection requests, newest first, so the requester sees the decision. */
  async mine(user: AuthUser) {
    if (user.type !== 'STAFF' || !user.employeeId) throw new AppException('FORBIDDEN');
    const rows = await this.prisma.approvalRequest.findMany({
      where: {
        requestedById: user.employeeId,
        type: { in: DECIDABLE },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => {
      const change = r.type === 'CHANGE_REQUEST' ? this.changes.payloadOf(r) : null;
      return {
        id: r.id,
        type: r.type,
        // a change request names the record and shows what was proposed (diff at the time it was sent)
        title: change?.label ?? null,
        detail: change ? { kind: change.kind, ...opOf(change.data), diff: change.diff } : null,
        entityType: r.entityType,
        entityId: r.entityId,
        status: r.status,
        reason: r.reason,
        decisionNote: r.decisionNote,
        requestedAt: r.createdAt.toISOString(),
        decidedAt: r.decidedAt?.toISOString() ?? null,
      };
    });
  }

  private async vendorItems(user: AuthUser): Promise<PendingApproval[]> {
    const page = await this.vendors.list(
      Object.assign(new VendorListQueryDto(), {
        status: 'PENDING_APPROVAL',
        page: 1,
        pageSize: SOURCE_CAP,
      }),
      user,
    );
    const rows = page.data as {
      id: string;
      firm: string;
      type: string;
      createdAt: Date;
      createdBy: string | null;
    }[];
    const creators = await this.creatorNames(rows.map((r) => r.createdBy));
    return rows
      .filter((v) => v.createdBy !== user.id || !VendorsService.addNeedsOtherApprover(user))
      .map((v) => ({
        key: `VENDOR_ONBOARD:${v.id}`,
        type: 'VENDOR_ONBOARD',
        entityId: v.id,
        title: v.firm,
        subtype: v.type,
        requestedByName: (v.createdBy && creators.get(v.createdBy)) || null,
        requestedAt: v.createdAt.toISOString(),
        note: null,
        approvePath: `/vendors/${v.id}/approve`,
        rejectPath: `/vendors/${v.id}/reject`,
        reasonRequiredOnReject: true,
      }));
  }

  private async blacklistItems(user: AuthUser): Promise<PendingApproval[]> {
    const page = await this.blacklist.list(
      Object.assign(new BlacklistListQueryDto(), {
        pendingMine: true,
        page: 1,
        pageSize: SOURCE_CAP,
      }),
      user,
    );
    const rows = page.data as {
      id: string;
      status: string;
      kind: string;
      entityLabel: string | null;
      remarks: string | null;
      createdAt: Date;
      updatedAt: Date;
      reason: { label: string };
      requestedBy: { name: string };
    }[];
    return rows
      .filter((r) => r.status === 'REQUESTED' || r.status === 'REINSTATEMENT_REQUESTED')
      .map((r) => {
        const lift = r.status === 'REINSTATEMENT_REQUESTED';
        return {
          key: `${lift ? 'BLACKLIST_LIFT' : 'BLACKLIST'}:${r.id}`,
          type: lift ? 'BLACKLIST_LIFT' : 'BLACKLIST',
          entityId: r.id,
          title: r.entityLabel ?? '-',
          subtype: r.kind,
          requestedByName: r.requestedBy.name,
          requestedAt: (lift ? r.updatedAt : r.createdAt).toISOString(),
          note: r.remarks ?? r.reason.label,
          approvePath: lift ? `/blacklist/${r.id}/reinstate` : `/blacklist/${r.id}/approve`,
          rejectPath: lift ? `/blacklist/${r.id}/reinstate/reject` : `/blacklist/${r.id}/reject`,
          reasonRequiredOnReject: true,
        } satisfies PendingApproval;
      });
  }

  private async creatorNames(ids: (string | null)[]): Promise<Map<string, string>> {
    const uniq = [...new Set(ids.filter((x): x is string => !!x))];
    if (!uniq.length) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: uniq } },
      select: { id: true, employee: { select: { name: true } } },
    });
    return new Map(users.flatMap((u) => (u.employee ? [[u.id, u.employee.name] as const] : [])));
  }
}
