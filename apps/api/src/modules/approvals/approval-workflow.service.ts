import { isAdminOnly, needsChangeApproval } from '@atol/shared';
import { Injectable } from '@nestjs/common';
import { ApprovalRequest, ApprovalType, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  checkApprover,
  maxApproverRank,
  rankOfRoles,
  ROLE_RANK,
} from '../blacklist/domain/approval';
import { TaskNotifier } from '../escalation/task-notifier.service';
import { OrgTreeService } from '../org/org-tree.service';

/**
 * Default approver rank per type when no `ApprovalRule` names one (doc 03 section 6). Deadline extension: the Branch
 * Manager and above, the same people who may extend beyond the limit alone (D-89). Costlier selection: the permission
 * `quotes.approve_variance` is the gate, so any rank holding it may decide (rank 7 = Regional Manager and above).
 */
const DEFAULT_RANK: Partial<Record<ApprovalType, number>> = {
  DEADLINE_EXTENSION: 8,
  COSTLIER_SELECTION: 7,
};

const KIND_KEY: Partial<Record<ApprovalType, string>> = {
  DEADLINE_EXTENSION: 'extension',
  COSTLIER_SELECTION: 'costlier',
  CHANGE_REQUEST: 'change',
};

export interface RaiseInput {
  type: 'DEADLINE_EXTENSION' | 'COSTLIER_SELECTION' | 'CHANGE_REQUEST';
  /** Enquiry / Placement / Quote, or the record kind of a change request (role, setting). */
  entityType: string;
  entityId: string;
  /** Record that the decision acts on (requirement for an extension, quote for a selection), for the audit trail. */
  branchId: string | null;
  user: AuthUser;
  reason: string;
  payload: Record<string, unknown>;
  /** Short label shown in the approver notification (requirement number, vendor firm). */
  label: string;
}

/**
 * Generic request, decide and notify steps shared by the deadline-extension and costlier-selection approvals (US-M21-08,
 * doc 04 section 5, doc 03 section 6). The business action itself is done by the owning module when the request is
 * approved; this service owns the ApprovalRequest row, the rank rule, the audit entries and the notifications.
 */
@Injectable()
export class ApprovalWorkflow {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tree: OrgTreeService,
    private readonly notifier: TaskNotifier,
  ) {}

  employeeOf(user: AuthUser): string {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    return user.employeeId;
  }

  async requesterInfo(employeeId: string): Promise<{ rank: number; verticalId: string }> {
    const e = await this.prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: { verticalId: true, designation: { select: { level: { select: { rank: true } } } } },
    });
    return { rank: e.designation.level.rank, verticalId: e.verticalId };
  }

  async ruleRank(type: ApprovalType, verticalId: string): Promise<number> {
    const rule = await this.prisma.approvalRule.findFirst({
      where: { type, isActive: true, OR: [{ verticalId }, { verticalId: null }] },
      orderBy: { verticalId: { sort: 'desc', nulls: 'last' } },
      include: { approverRole: { select: { code: true } } },
    });
    return (rule && ROLE_RANK[rule.approverRole.code]) || DEFAULT_RANK[type] || 7;
  }

  /** Rank, self and permission rules for one decider; never throws. */
  async check(
    user: AuthUser,
    type: ApprovalType,
    requesterEmployeeId: string,
  ): Promise<'OK' | 'SELF' | 'NOT_ELIGIBLE'> {
    if (type === 'COSTLIER_SELECTION' && !user.permissions.has('quotes.approve_variance'))
      return 'NOT_ELIGIBLE';
    if (type === 'CHANGE_REQUEST') {
      // administrator, MD or Director (`access.approvals`): any of them except the requester, no rank rule (G1)
      if (!user.permissions.has('access.approvals') || !user.employeeId) return 'NOT_ELIGIBLE';
      if (user.employeeId === requesterEmployeeId) return 'SELF';
      // D-92 (doc 03 section 6, "ADM -> MD or Director"): what the administrator sends is decided by MD / Director only
      if (!needsChangeApproval(user.roles) && (await this.sentByProposer(requesterEmployeeId)))
        return 'NOT_ELIGIBLE';
      return 'OK';
    }
    const { rank, verticalId } = await this.requesterInfo(requesterEmployeeId);
    return checkApprover({
      requesterEmployeeId,
      requesterRank: rank,
      approverEmployeeId: user.employeeId,
      approverRank: rankOfRoles(user.roles),
      ruleRank: await this.ruleRank(type, verticalId),
    });
  }

  /**
   * The change requests `user` may decide, as a query filter: the same rules as `check` for CHANGE_REQUEST (holder of
   * `access.approvals`, never the requester; an administrator decides only what an MD / Director sent), so the inbox
   * needs no per-row query and an old eligible request is not pushed out by ineligible ones. `null` = none.
   */
  changeRequestFilter(user: AuthUser): Prisma.ApprovalRequestWhereInput | null {
    if (!user.permissions.has('access.approvals') || !user.employeeId) return null;
    const requesterHasRole = (code: string | string[]): Prisma.ApprovalRequestWhereInput => ({
      requestedBy: {
        users: {
          is: {
            userRoles: {
              some: { role: { code: Array.isArray(code) ? { in: code } : code } },
            },
          },
        },
      },
    });
    return {
      type: 'CHANGE_REQUEST',
      requestedById: { not: user.employeeId },
      // the roles of the requester's login: sent by an MD / Director (and not the administrator) = needsChangeApproval
      ...(needsChangeApproval(user.roles)
        ? {}
        : { AND: [requesterHasRole(['MD', 'DIRECTOR']), { NOT: requesterHasRole('ADMIN') }] }),
    };
  }

  async assertMayDecide(user: AuthUser, type: ApprovalType, requesterEmployeeId: string) {
    const r = await this.check(user, type, requesterEmployeeId);
    if (r === 'SELF') throw new AppException('SELF_APPROVAL_FORBIDDEN');
    if (r === 'NOT_ELIGIBLE') throw new AppException('APPROVER_NOT_ELIGIBLE');
  }

  /** Role codes of the active user behind an employee (empty when the employee has no login). */
  private async roleCodesOf(employeeId: string): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { employeeId },
      select: { userRoles: { select: { role: { select: { code: true } } } } },
    });
    return users.flatMap((u) => u.userRoles.map((r) => r.role.code));
  }

  /** True when the requester is the administrator (D-97): the decider then acts for it within its grant limits. */
  async requesterIsAdmin(requesterEmployeeId: string): Promise<boolean> {
    return isAdminOnly(await this.roleCodesOf(requesterEmployeeId));
  }

  /** True when the requester is not an MD / Director, i.e. the administrator (or another non-proposing role) sent it. */
  private async sentByProposer(requesterEmployeeId: string): Promise<boolean> {
    return !needsChangeApproval(await this.roleCodesOf(requesterEmployeeId));
  }

  /** Everyone who may decide a change request: holders of `access.approvals` with an employee record, never the requester. */
  async changeApprovers(requesterId: string): Promise<string[]> {
    const onlyMdDirector = await this.sentByProposer(requesterId);
    const users = await this.prisma.user.findMany({
      where: {
        type: 'STAFF',
        status: 'ACTIVE',
        employeeId: { not: null },
        userRoles: {
          some: {
            role: {
              isActive: true,
              rolePermissions: { some: { permission: { code: 'access.approvals' } } },
            },
          },
        },
      },
      select: { employeeId: true, userRoles: { select: { role: { select: { code: true } } } } },
    });
    return users
      .filter((u) => !onlyMdDirector || needsChangeApproval(u.userRoles.map((r) => r.role.code)))
      .map((u) => u.employeeId as string)
      .filter((id) => id !== requesterId);
  }

  /** First person on the requester's reporting chain who may decide it. */
  async approverFor(requesterId: string, type: ApprovalType): Promise<string[]> {
    const { rank, verticalId } = await this.requesterInfo(requesterId);
    const max = maxApproverRank(await this.ruleRank(type, verticalId), rank);
    const chain = await this.tree.resolveChain(requesterId);
    const first = chain.steps.find((s) => s.levelRank <= max);
    return first ? [first.employeeId] : [];
  }

  async pendingFor(type: ApprovalType, entityType: string, entityId: string) {
    return this.prisma.approvalRequest.findFirst({
      where: { type, entityType, entityId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Creates the PENDING row (one open request per record and type), audits it and tells the approver. */
  async raise(i: RaiseInput): Promise<ApprovalRequest> {
    const requesterId = this.employeeOf(i.user);
    const open = await this.pendingFor(i.type, i.entityType, i.entityId);
    if (open) throw new AppException('APPROVAL_PENDING', { approvalId: open.id });
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.approvalRequest.create({
        data: {
          type: i.type,
          entityType: i.entityType,
          entityId: i.entityId,
          requestedById: requesterId,
          reason: i.reason,
          payload: i.payload as Prisma.InputJsonValue,
          createdBy: i.user.id,
        },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'ApprovalRequest',
          entityId: r.id,
          branchId: i.branchId,
          after: {
            type: i.type,
            entityType: i.entityType,
            entityId: i.entityId,
            status: 'PENDING',
          },
          reason: i.reason,
        },
        tx,
      );
      return r;
    });
    const approvers =
      i.type === 'CHANGE_REQUEST'
        ? await this.changeApprovers(requesterId)
        : await this.approverFor(requesterId, i.type);
    await this.notifier.inApp(approvers, {
      type: 'approval.requested',
      titleKey: 'notif.approval.requested.title',
      bodyKey: `notif.approval.requested.${KIND_KEY[i.type]}`,
      params: { label: i.label },
      severity: 'INFO',
      entityType: 'ApprovalRequest',
      entityId: row.id,
      deepLink: '/approvals',
      dedupeKey: `apr:${row.id}:requested`,
    });
    return row;
  }

  /** Marks the request decided inside the caller's transaction; false when somebody decided it first. */
  async close(
    tx: Prisma.TransactionClient,
    r: ApprovalRequest,
    approverEmployeeId: string,
    status: 'APPROVED' | 'REJECTED' | 'CANCELLED',
    note: string | undefined,
    branchId: string | null,
  ): Promise<void> {
    const res = await tx.approvalRequest.updateMany({
      // a withdrawal loses to an approver who already claimed the request (the change may be applying right now)
      where: {
        id: r.id,
        status: 'PENDING',
        ...(status === 'CANCELLED' ? { approverId: null } : {}),
      },
      data: {
        status,
        approverId: status === 'CANCELLED' ? null : approverEmployeeId,
        decidedAt: new Date(),
        decisionNote: note,
      },
    });
    if (!res.count) throw new AppException('VERSION_CONFLICT');
    await this.audit.record(
      {
        action: status === 'APPROVED' ? 'APPROVE' : status === 'REJECTED' ? 'REJECT' : 'UPDATE',
        entity: 'ApprovalRequest',
        entityId: r.id,
        branchId,
        before: { status: 'PENDING' },
        after: { status, type: r.type, entityType: r.entityType, entityId: r.entityId },
        reason: note,
      },
      tx,
    );
  }

  async tellRequester(r: ApprovalRequest, decision: 'APPROVED' | 'REJECTED', label: string) {
    await this.notifier.inApp([r.requestedById], {
      type: 'approval.decided',
      titleKey: `notif.approval.${decision === 'APPROVED' ? 'approved' : 'rejected'}.title`,
      bodyKey: `notif.approval.decided.${KIND_KEY[r.type] ?? 'costlier'}`,
      params: { label },
      severity: decision === 'APPROVED' ? 'INFO' : 'WARN',
      entityType: 'ApprovalRequest',
      entityId: r.id,
      deepLink: '/approvals',
      dedupeKey: `apr:${r.id}:${decision}`,
    });
  }
}
