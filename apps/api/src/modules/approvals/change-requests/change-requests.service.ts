import { Inject, Injectable } from '@nestjs/common';
import { ADMIN_APPROVAL_CODES, needsChangeApproval } from '@atol/shared';
import { ApprovalRequest, Prisma } from '@prisma/client';
import type { AuthUser } from '../../../common/auth-user';
import { AuditService } from '../../../common/audit/audit.service';
import { AppException } from '../../../common/exceptions/app.exception';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ApprovalWorkflow } from '../approval-workflow.service';
import { CHANGE_KINDS, ChangeDiff, ChangeKind } from './change-kinds';
import type { SubmitChangeRequestDto } from './change-requests.dto';

/** Shape of `ApprovalRequest.payload` for type CHANGE_REQUEST. */
export interface ChangePayload {
  kind: string;
  label: string;
  data: Record<string, unknown>;
  /** Diff at submit time; the inbox recomputes it live (`describe`). */
  diff: ChangeDiff[];
  /** Set right after the change was applied. A claimed request that carries it is only closed, never applied again. */
  appliedAt?: string;
}

/**
 * Generic change-request layer for the "A" cells of doc 03 (G1, D-91): an MD / Director submits an administrative change,
 * it is validated and stored as a pending ApprovalRequest (type CHANGE_REQUEST), another holder of `access.approvals`
 * decides it, and only then is it applied through the normal service path. Request, decision and application are audited.
 */
@Injectable()
export class ChangeRequestService {
  private readonly byKind: Map<string, ChangeKind>;

  constructor(
    @Inject(CHANGE_KINDS) kinds: ChangeKind[],
    private readonly workflow: ApprovalWorkflow,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    this.byKind = new Map(kinds.map((k) => [k.kind, k]));
  }

  kinds(): { kind: string; permission: string }[] {
    return [...this.byKind.values()].map((k) => ({ kind: k.kind, permission: k.permission }));
  }

  private kindOf(kind: string): ChangeKind {
    const k = this.byKind.get(kind);
    if (!k)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [
          { field: 'kind', code: 'ENUM', params: { values: [...this.byKind.keys()].join(', ') } },
        ],
      });
    return k;
  }

  /** Validates (as the requester would for the direct route) and stores the pending request. */
  async submit(dto: SubmitChangeRequestDto, user: AuthUser) {
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    // Only the roles that cannot write directly send a request (MD / Director, and the administrator, D-92). Anyone else
    // holding the permission (a branch manager, CMO / CFO) writes through the route inside their own data scope; sending
    // would let an approver apply what the requester's scope or "own record only" rule forbids.
    if (!needsChangeApproval(user.roles) && !user.roles.includes('ADMIN'))
      throw new AppException('FORBIDDEN', { reason: 'NOT_A_PROPOSER' });
    const requester = this.workflow.employeeOf(user);
    const kind = this.kindOf(dto.kind);
    if (!user.permissions.has(kind.permission)) throw new AppException('FORBIDDEN');
    const prepared = await kind.validate(user, dto.payload);
    const payload: ChangePayload = {
      kind: kind.kind,
      label: prepared.label,
      data: prepared.data,
      diff: prepared.diff,
    };
    const row = await this.workflow.raise({
      type: 'CHANGE_REQUEST',
      entityType: prepared.entityType,
      entityId: prepared.entityId,
      branchId: null,
      user,
      reason: dto.reason,
      payload: payload as unknown as Record<string, unknown>,
      label: prepared.label,
    });
    return { id: row.id, status: 'PENDING' as const, kind: kind.kind, requestedById: requester };
  }

  payloadOf(r: Pick<ApprovalRequest, 'payload'>): ChangePayload | null {
    const p = r.payload as Partial<ChangePayload> | null;
    return p && typeof p.kind === 'string' && p.data ? (p as ChangePayload) : null;
  }

  /** Inbox row: live diff against the current state, or the reason the request can no longer be applied. */
  async describe(r: ApprovalRequest): Promise<{
    kind: string;
    label: string;
    diff: ChangeDiff[];
    stale?: string;
  } | null> {
    const p = this.payloadOf(r);
    if (!p) return null;
    const kind = this.byKind.get(p.kind);
    if (!kind) return { kind: p.kind, label: p.label, diff: p.diff, stale: 'UNKNOWN_KIND' };
    try {
      const live = await kind.describe(p.data);
      return {
        kind: p.kind,
        label: live.label,
        diff: live.diff,
        ...(live.diff.length ? {} : { stale: 'NO_CHANGE' }),
      };
    } catch (e) {
      return {
        kind: p.kind,
        label: p.label,
        diff: p.diff,
        stale: e instanceof AppException ? e.code : 'INVALID',
      };
    }
  }

  /**
   * Approval: re-validate as the approver (an approver can only apply what they could grant themselves), claim the
   * request so a concurrent decision loses, apply through the normal path, mark it applied, audit the application. A failed
   * application releases the claim and leaves the request pending.
   *
   * Applying and closing are two steps (the kinds' services run their own transactions, so they cannot share one). To make
   * that safe, the request is marked `appliedAt` right after the change was applied. When closing then fails, the request
   * stays PENDING and claimed; the next approval attempt sees the mark, does not apply again and only closes it (`resumed`).
   * Without the mark a claimed request is never touched again (VERSION_CONFLICT), so a change cannot be applied twice.
   */
  async approve(r: ApprovalRequest, approver: AuthUser, approverEmployeeId: string) {
    const p = this.payloadOf(r);
    if (!p) throw new AppException('INVALID_STATE_TRANSITION', { entity: 'ApprovalRequest' });
    if (r.approverId) {
      if (!p.appliedAt) throw new AppException('VERSION_CONFLICT');
      return { ...p, resumed: true as const, deciderId: r.approverId };
    }
    const kind = this.kindOf(p.kind);
    // the approver applies it, so they must hold the kind's permission themselves (admin, MD and Director do)
    if (!approver.permissions.has(kind.permission)) throw new AppException('APPROVER_NOT_ELIGIBLE');
    // D-97: an MD / Director decides what the administrator asked for; the grant limits are the administrator's (checked
    // when it was sent and again here), not the decider's own rights. Only for role and field-group changes.
    const actor =
      (ADMIN_APPROVAL_CODES as readonly string[]).includes(kind.permission) &&
      (await this.workflow.requesterIsAdmin(r.requestedById))
        ? { ...approver, roles: [...new Set([...approver.roles, 'ADMIN'])] }
        : approver;
    await kind.validate(actor, p.data);
    await this.claim(r.id, approverEmployeeId);
    try {
      // A request whose claim was released by hand may already have been applied (the failure was after the change and
      // before the mark). When the live record already shows what was asked for, there is nothing left to apply.
      const live = await Promise.resolve()
        .then(() => kind.describe(p.data))
        .catch(() => null);
      if (!live || live.diff.length)
        await kind.apply(actor, p.data, { requestId: r.id, reason: r.reason });
    } catch (e) {
      await this.release(r.id, approverEmployeeId);
      throw e;
    }
    // from here on the change is in place: the claim is kept whatever happens next
    await this.markApplied(r, p, approverEmployeeId);
    await this.audit.record({
      action: 'UPDATE',
      entity: 'ApprovalRequest',
      entityId: r.id,
      before: { applied: false },
      after: { applied: true, kind: p.kind, label: p.label, diff: p.diff },
      reason: `change request applied by ${approverEmployeeId}`,
    });
    return { ...p, resumed: false as const, deciderId: approverEmployeeId };
  }

  private async markApplied(r: ApprovalRequest, p: ChangePayload, approverEmployeeId: string) {
    const marked = { ...p, appliedAt: new Date().toISOString() };
    for (let attempt = 1; ; attempt++) {
      try {
        await this.prisma.approvalRequest.updateMany({
          where: { id: r.id, status: 'PENDING', approverId: approverEmployeeId },
          data: { payload: marked as unknown as Prisma.InputJsonValue },
        });
        return;
      } catch (e) {
        if (attempt >= 3) throw e;
      }
    }
  }

  /** Reject also claims first, so approve and reject cannot both win. */
  async claim(requestId: string, employeeId: string) {
    const res = await this.prisma.approvalRequest.updateMany({
      where: { id: requestId, status: 'PENDING', approverId: null },
      data: { approverId: employeeId },
    });
    if (!res.count) throw new AppException('VERSION_CONFLICT');
  }

  /** How long a claim may sit without the change being applied before somebody may release it by hand (D-96 gap b). */
  static readonly STUCK_AFTER_MS = 10 * 60 * 1000;

  /**
   * Safe way out of a stuck request (a failure between applying the change and recording `appliedAt` leaves it claimed):
   * only a request that is claimed for more than ten minutes and carries no `appliedAt` mark is released, never
   * automatically. The change may already have been applied, so the person is told to check the record history first.
   * The claim time is the row's last update, which a claim sets and nothing else touches while the request is waiting.
   */
  async releaseClaim(r: ApprovalRequest, user: AuthUser, reason: string, now = new Date()) {
    const p = this.payloadOf(r);
    const stuck =
      r.type === 'CHANGE_REQUEST' &&
      r.status === 'PENDING' &&
      !!r.approverId &&
      !!p &&
      !p.appliedAt &&
      now.getTime() - r.updatedAt.getTime() > ChangeRequestService.STUCK_AFTER_MS;
    if (!stuck) throw new AppException('CLAIM_NOT_STUCK');
    const res = await this.prisma.approvalRequest.updateMany({
      where: {
        id: r.id,
        status: 'PENDING',
        approverId: r.approverId,
        updatedAt: r.updatedAt,
      },
      data: { approverId: null },
    });
    if (!res.count) throw new AppException('VERSION_CONFLICT');
    await this.audit.record({
      action: 'UPDATE',
      entity: 'ApprovalRequest',
      entityId: r.id,
      actorId: user.id,
      before: { claimedBy: r.approverId, claimedAt: r.updatedAt.toISOString() },
      after: { claimedBy: null, kind: p?.kind, label: p?.label },
      reason: `claim released by hand: ${reason}`,
    });
    return { id: r.id, status: 'PENDING' as const };
  }

  async release(requestId: string, employeeId: string) {
    await this.prisma.approvalRequest.updateMany({
      where: { id: requestId, status: 'PENDING', approverId: employeeId },
      data: { approverId: null },
    });
  }
}
