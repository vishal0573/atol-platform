import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { toPage, type Page } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BlacklistService } from '../blacklist/blacklist.service';
import { BlacklistListQueryDto } from '../blacklist/dto/blacklist.dto';
import { VendorsService } from '../supply/vendors.service';
import { VendorListQueryDto } from '../supply/dto/supply.dto';
import type { ApprovalListQueryDto } from './approvals.dto';

export type PendingApprovalType = 'VENDOR_ONBOARD' | 'BLACKLIST' | 'BLACKLIST_LIFT';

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
}

const SOURCE_CAP = 100;

/**
 * "Pending approvals in my scope" (US-M21-08). Aggregates the existing approval sources and reuses their services, so
 * scope filtering, approver-rank rules and the permission checks stay in one place. Decisions go through the source
 * endpoints (`POST /vendors/:id/approve|reject`, `POST /blacklist/:id/approve|reject|reinstate`).
 * Deadline-extension and costlier-selection approvals have no approval workflow in the API yet (extension beyond the
 * limit is refused for non-approvers, a costlier selection is a reason-mandatory audited action), so they are not listed.
 */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly vendors: VendorsService,
    private readonly blacklist: BlacklistService,
    private readonly prisma: PrismaService,
  ) {}

  async pending(q: ApprovalListQueryDto, user: AuthUser): Promise<Page<PendingApproval>> {
    const canVendors = user.permissions.has('vendors.approve');
    const canBlacklist = user.permissions.has('blacklist.approve');
    if (user.type !== 'STAFF' || (!canVendors && !canBlacklist))
      throw new AppException('FORBIDDEN');

    const items: PendingApproval[] = [];
    if (canVendors && (!q.type || q.type === 'VENDOR_ONBOARD'))
      items.push(...(await this.vendorItems(user)));
    if (canBlacklist && (!q.type || q.type === 'BLACKLIST' || q.type === 'BLACKLIST_LIFT')) {
      const all = await this.blacklistItems(user);
      items.push(...all.filter((i) => !q.type || i.type === q.type));
    }
    items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt) || a.key.localeCompare(b.key));
    const start = (q.page - 1) * q.pageSize;
    return toPage(items.slice(start, start + q.pageSize), items.length, q);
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
    return rows.map((v) => ({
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
