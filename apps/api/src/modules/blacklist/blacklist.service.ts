import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ApprovalType,
  AuditAction,
  BlacklistEntityType,
  BlacklistEntry,
  BlacklistStatus,
  Prisma,
} from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { TaskNotifier } from '../escalation/task-notifier.service';
import { OrgTreeService } from '../org/org-tree.service';
import { fieldError, requireReason } from '../requirements/guards';
import { TimersService } from '../requirements/timers.service';
import {
  DEFAULT_APPROVER_RANK,
  checkApprover,
  maxApproverRank,
  rankOfRoles,
  ROLE_RANK,
} from './domain/approval';
import {
  BLACKLIST_MACHINE,
  BlacklistAction,
  BLOCKING,
  MAX_SUSPENSION_DAYS,
  OPEN_ENTRY,
} from './domain/blacklist.machine';
import {
  ApproveBlacklistDto,
  BlacklistCheckQueryDto,
  BlacklistListQueryDto,
  CreateBlacklistDto,
  DecisionNoteDto,
  ReinstatementRequestDto,
} from './dto/blacklist.dto';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

const INCLUDE = {
  reason: { select: { id: true, code: true, label: true, labelHi: true } },
  requestedBy: { select: { id: true, name: true, homeBranchId: true } },
  approvedBy: { select: { id: true, name: true } },
} satisfies Prisma.BlacklistEntryInclude;

const DAY = 86_400_000;

/**
 * Blacklist and suspension (M11, ATOL-419): request, approval by level (ApprovalRule + separation of duties), scheduled
 * activation and expiry as BullMQ delayed jobs, reinstatement that also needs approval, vendor status upkeep and the
 * history of every decision (ApprovalRequest rows + audit). Nothing is deleted. The blocking checks themselves live in
 * `BlacklistLookupService` (supply) so matching, allocation and quotes can call them without depending on this module.
 */
@Injectable()
export class BlacklistService implements OnModuleInit {
  private readonly logger = new Logger(BlacklistService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly tree: OrgTreeService,
    private readonly notifier: TaskNotifier,
    private readonly timers: TimersService,
    private readonly cls: ClsService,
  ) {}

  onModuleInit(): void {
    this.timers.register('blacklist-effective', (p) =>
      this.cls.run(() => this.applyDue(String(p['entryId'])).then(() => undefined)),
    );
  }

  // ------------------------------------------------------------------ helpers

  private employee(user: AuthUser): string {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    return user.employeeId;
  }

  private async load(user: AuthUser, id: string) {
    return this.scope.requireVisible(
      user,
      'BlacklistEntry',
      (where) => this.prisma.blacklistEntry.findFirst({ where, include: INCLUDE }),
      { id },
    );
  }

  private async requesterRank(employeeId: string): Promise<{ rank: number; verticalId: string }> {
    const e = await this.prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: { verticalId: true, designation: { select: { level: { select: { rank: true } } } } },
    });
    return { rank: e.designation.level.rank, verticalId: e.verticalId };
  }

  /** Rank named by the approval rule for this type (vertical rule first, then the general one, default RM). */
  private async ruleRank(type: ApprovalType, verticalId: string): Promise<number> {
    const rule = await this.prisma.approvalRule.findFirst({
      where: { type, isActive: true, OR: [{ verticalId }, { verticalId: null }] },
      orderBy: { verticalId: { sort: 'desc', nulls: 'last' } },
      include: { approverRole: { select: { code: true } } },
    });
    return (rule && ROLE_RANK[rule.approverRole.code]) || DEFAULT_APPROVER_RANK;
  }

  /** Throws unless `user` may decide a request raised by `requesterId` (self, level and permission rules). */
  private async assertMayDecide(
    user: AuthUser,
    type: ApprovalType,
    requesterId: string,
  ): Promise<void> {
    const { rank, verticalId } = await this.requesterRank(requesterId);
    const result = checkApprover({
      requesterEmployeeId: requesterId,
      requesterRank: rank,
      approverEmployeeId: user.employeeId,
      approverRank: rankOfRoles(user.roles),
      ruleRank: await this.ruleRank(type, verticalId),
    });
    if (result === 'SELF') throw new AppException('SELF_APPROVAL_FORBIDDEN');
    if (result === 'NOT_ELIGIBLE') throw new AppException('APPROVER_NOT_ELIGIBLE');
  }

  /** Who is told about a new request: the first person on the requester's chain who may approve it. */
  private async approverFor(requesterId: string, type: ApprovalType): Promise<string[]> {
    const { rank, verticalId } = await this.requesterRank(requesterId);
    const max = maxApproverRank(await this.ruleRank(type, verticalId), rank);
    const chain = await this.tree.resolveChain(requesterId);
    const first = chain.steps.find((s) => s.levelRank <= max);
    return first ? [first.employeeId] : [];
  }

  private async entityLabel(type: BlacklistEntityType, id: string): Promise<string | null> {
    if (type === 'VEHICLE')
      return (
        (await this.prisma.vehicle.findUnique({ where: { id }, select: { regNo: true } }))?.regNo ??
        null
      );
    if (type === 'DRIVER')
      return (
        (await this.prisma.driver.findUnique({ where: { id }, select: { name: true } }))?.name ??
        null
      );
    return (
      (await this.prisma.vendor.findUnique({ where: { id }, select: { firm: true } }))?.firm ?? null
    );
  }

  private async assertEntityExists(type: BlacklistEntityType, id: string): Promise<void> {
    const found =
      type === 'VEHICLE'
        ? await this.prisma.vehicle.count({ where: { id, deletedAt: null } })
        : type === 'DRIVER'
          ? await this.prisma.driver.count({ where: { id, deletedAt: null } })
          : await this.prisma.vendor.count({ where: { id, deletedAt: null } });
    if (!found) throw fieldError('entityId', 'REF_NOT_FOUND');
  }

  /** Vendor status follows its blocking entries (blacklist beats suspension); lifted entries return it to ACTIVE. */
  private async syncVendorStatus(tx: Prisma.TransactionClient, e: BlacklistEntry): Promise<void> {
    if (e.entityType !== 'VENDOR' && e.entityType !== 'OWNER') return;
    const vendor = await tx.vendor.findUnique({
      where: { id: e.entityId },
      select: { id: true, status: true },
    });
    if (!vendor) return;
    const blocking = await tx.blacklistEntry.findMany({
      where: {
        entityId: e.entityId,
        entityType: { in: ['VENDOR', 'OWNER'] },
        status: { in: [...BLOCKING] },
      },
      select: { kind: true },
    });
    const next = blocking.some((b) => b.kind === 'BLACKLIST')
      ? 'BLACKLISTED'
      : blocking.length
        ? 'SUSPENDED'
        : vendor.status === 'BLACKLISTED' || vendor.status === 'SUSPENDED'
          ? 'ACTIVE'
          : vendor.status;
    if (next !== vendor.status)
      await tx.vendor.update({ where: { id: vendor.id }, data: { status: next } });
  }

  private record(
    tx: Prisma.TransactionClient,
    e: Pick<BlacklistEntry, 'id'>,
    kind: AuditAction,
    action: string,
    from: BlacklistStatus | null,
    to: BlacklistStatus,
    extra: {
      reason?: string;
      data?: Record<string, unknown>;
      system?: boolean;
      branchId?: string | null;
    } = {},
  ) {
    return this.audit.record(
      {
        action: kind,
        entity: 'BlacklistEntry',
        entityId: e.id,
        branchId: extra.branchId,
        actorRole: extra.system ? 'SYSTEM' : undefined,
        before: from ? { status: from } : undefined,
        after: { status: to, action, ...(extra.data ?? {}) },
        reason: extra.reason,
      },
      tx,
    );
  }

  private async scheduleDue(e: BlacklistEntry): Promise<void> {
    const now = Date.now();
    if (e.status === 'APPROVED_SCHEDULED' && e.effectiveFrom.getTime() > now)
      await this.timers.schedule(
        'blacklist-effective',
        { entryId: e.id },
        `blk_${e.id}_${e.effectiveFrom.getTime()}`,
        e.effectiveFrom,
      );
    if (e.until && BLOCKING.concat(['APPROVED_SCHEDULED']).includes(e.status))
      await this.timers.schedule(
        'blacklist-effective',
        { entryId: e.id },
        `blk_${e.id}_${e.until.getTime()}`,
        e.until,
      );
  }

  private async tell(
    employeeIds: string[],
    code: string,
    e: BlacklistEntry,
    key: string,
    extra: Record<string, unknown> = {},
  ) {
    const label = await this.entityLabel(e.entityType, e.entityId);
    await this.notifier.push(
      employeeIds,
      code,
      `bl:${e.id}:${key}`.slice(0, 50),
      { entryId: e.id, entityType: e.entityType, entity: label, kind: e.kind, ...extra },
      { type: 'BlacklistEntry', id: e.id },
    );
  }

  // ------------------------------------------------------------------ reads

  async list(q: BlacklistListQueryDto, user: AuthUser) {
    const and: Prisma.BlacklistEntryWhereInput[] = [];
    if (q.entityType) and.push({ entityType: q.entityType });
    if (q.kind) and.push({ kind: q.kind });
    if (q.status) and.push({ status: q.status });
    if (q.entityId) and.push({ entityId: q.entityId });
    if (q.reasonId) and.push({ reasonId: q.reasonId });
    if (q.active !== undefined)
      and.push(
        q.active ? { status: { in: [...BLOCKING] } } : { NOT: { status: { in: [...BLOCKING] } } },
      );
    if (q.pendingMine) {
      const mine = rankOfRoles(user.roles);
      const pending = await this.prisma.approvalRequest.findMany({
        take: REPORT_ROW_CAP,
        where: { status: 'PENDING', entityType: 'BlacklistEntry' },
        select: { entityId: true, requestedById: true, type: true },
      });
      const ok: string[] = [];
      for (const p of pending) {
        try {
          const { rank, verticalId } = await this.requesterRank(p.requestedById);
          if (
            checkApprover({
              requesterEmployeeId: p.requestedById,
              requesterRank: rank,
              approverEmployeeId: user.employeeId,
              approverRank: mine,
              ruleRank: await this.ruleRank(p.type, verticalId),
            }) === 'OK'
          )
            ok.push(p.entityId);
        } catch {
          /* requester gone: skip */
        }
      }
      and.push({ id: { in: ok } });
    }
    const where = await this.scope.scoped<Prisma.BlacklistEntryWhereInput>(
      user,
      'BlacklistEntry',
      and.length ? { AND: and } : {},
    );
    const { skip, take } = toSkipTake(q);
    const [total, rows] = await Promise.all([
      this.prisma.blacklistEntry.count({ where }),
      this.prisma.blacklistEntry.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
    ]);
    const labels = await Promise.all(rows.map((r) => this.entityLabel(r.entityType, r.entityId)));
    return toPage(
      rows.map((r, i) => ({ ...r, entityLabel: labels[i] })),
      total,
      q,
    );
  }

  async get(id: string, user: AuthUser) {
    const e = await this.load(user, id);
    const approvals = await this.prisma.approvalRequest.findMany({
      where: { entityType: 'BlacklistEntry', entityId: id },
      orderBy: { createdAt: 'asc' },
      include: {
        requestedBy: { select: { id: true, name: true } },
        approver: { select: { id: true, name: true } },
      },
    });
    return { ...e, entityLabel: await this.entityLabel(e.entityType, e.entityId), approvals };
  }

  /** `GET /blacklist/check`: used by app forms before an entity is offered. */
  async check(q: BlacklistCheckQueryDto): Promise<{ blocked: boolean; entryId?: string }> {
    const now = new Date();
    const types: BlacklistEntityType[] =
      q.entityType === 'VENDOR' || q.entityType === 'OWNER' ? ['VENDOR', 'OWNER'] : [q.entityType];
    const e = await this.prisma.blacklistEntry.findFirst({
      where: {
        entityType: { in: types },
        entityId: q.entityId,
        OR: [{ active: true }, { status: 'APPROVED_SCHEDULED' }],
        effectiveFrom: { lte: now },
        AND: [{ OR: [{ until: null }, { until: { gt: now } }] }],
      },
      select: { id: true },
    });
    return e ? { blocked: true, entryId: e.id } : { blocked: false };
  }

  // ------------------------------------------------------------------ request / approve / reject

  async request(dto: CreateBlacklistDto, user: AuthUser) {
    const requesterId = this.employee(user);
    const kind = dto.kind ?? 'BLACKLIST';
    const now = new Date();
    await this.assertEntityExists(dto.entityType, dto.entityId);
    await requireReason(this.prisma, dto.reasonCodeId, ['BLACKLIST'], 'reasonCodeId');
    const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : now;
    const until = dto.until ? new Date(dto.until) : null;
    if (kind === 'SUSPENSION') {
      if (!until) throw fieldError('until', 'REQUIRED');
      if (until <= now) throw fieldError('until', 'INVALID_DATE_RANGE');
      if (until.getTime() - effectiveFrom.getTime() > MAX_SUSPENSION_DAYS * DAY)
        throw fieldError('until', 'RANGE_TOO_LONG', { maxDays: MAX_SUSPENSION_DAYS });
    } else if (until && until <= effectiveFrom) {
      throw fieldError('until', 'INVALID_DATE_RANGE');
    }
    const open = await this.prisma.blacklistEntry.findFirst({
      where: {
        entityId: dto.entityId,
        entityType: dto.entityType,
        status: { in: [...OPEN_ENTRY] },
      },
      select: { id: true, status: true },
    });
    if (open)
      throw new AppException('BLACKLIST_ENTRY_OPEN', { entryId: open.id, status: open.status });

    if (dto.evidenceFileId) {
      // evidence must be a live file the requester uploaded and that is not already attached elsewhere
      const file = await this.prisma.fileObject.findFirst({
        where: {
          id: dto.evidenceFileId,
          deletedAt: null,
          createdBy: user.id,
          OR: [{ entityType: null }, { entityType: 'BlacklistEntry' }],
        },
        select: { id: true },
      });
      if (!file) throw fieldError('evidenceFileId', 'REF_NOT_FOUND');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const e = await tx.blacklistEntry.create({
        data: {
          entityType: dto.entityType,
          entityId: dto.entityId,
          kind,
          status: 'REQUESTED',
          reasonId: dto.reasonCodeId,
          remarks: dto.remarks,
          evidenceFileId: dto.evidenceFileId,
          requestedById: requesterId,
          effectiveFrom,
          until,
          reviewOn: dto.reviewOn ? new Date(dto.reviewOn) : null,
          createdBy: user.id,
        },
      });
      await tx.approvalRequest.create({
        data: {
          type: 'BLACKLIST',
          entityType: 'BlacklistEntry',
          entityId: e.id,
          requestedById: requesterId,
          reason: dto.remarks,
          payload: {
            entityType: dto.entityType,
            entityId: dto.entityId,
            kind,
          } as Prisma.InputJsonValue,
          createdBy: user.id,
        },
      });
      await this.record(tx, e, 'CREATE', 'request', null, 'REQUESTED', {
        reason: dto.remarks,
        data: { entityType: dto.entityType, entityId: dto.entityId, kind },
        branchId: user.scope.branchIds.length === 1 ? user.scope.branchIds[0] : undefined,
      });
      return e;
    });
    await this.tell(
      await this.approverFor(requesterId, 'BLACKLIST'),
      'approval_requested',
      created,
      'requested',
    );
    return this.get(created.id, user);
  }

  private async pendingRequest(entryId: string, type: ApprovalType) {
    const r = await this.prisma.approvalRequest.findFirst({
      where: { entityType: 'BlacklistEntry', entityId: entryId, type, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (!r)
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'BlacklistEntry',
        action: 'decide',
      });
    return r;
  }

  private decide(
    tx: Prisma.TransactionClient,
    requestId: string,
    approverId: string,
    status: 'APPROVED' | 'REJECTED',
    note?: string,
  ) {
    return tx.approvalRequest.update({
      where: { id: requestId },
      data: { status, approverId, decidedAt: new Date(), decisionNote: note },
    });
  }

  async approve(id: string, dto: ApproveBlacklistDto, user: AuthUser) {
    const approverId = this.employee(user);
    const e = await this.load(user, id);
    const now = new Date();
    const to: BlacklistStatus =
      e.effectiveFrom.getTime() > now.getTime() ? 'APPROVED_SCHEDULED' : 'ACTIVE';
    BLACKLIST_MACHINE.next(e.status, 'approve', to);
    const req = await this.pendingRequest(id, 'BLACKLIST');
    await this.assertMayDecide(user, 'BLACKLIST', e.requestedById);
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.blacklistEntry.updateMany({
        where: { id, status: 'REQUESTED' },
        data: {
          status: to,
          active: to === 'ACTIVE',
          approvedById: approverId,
          ...(dto.reviewOn ? { reviewOn: new Date(dto.reviewOn) } : {}),
        },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT');
      await this.decide(tx, req.id, approverId, 'APPROVED', dto.note);
      const u = await tx.blacklistEntry.findUniqueOrThrow({ where: { id } });
      await this.syncVendorStatus(tx, u);
      await this.record(tx, u, 'APPROVE', 'approve', 'REQUESTED', to, { reason: dto.note });
      return u;
    });
    await this.scheduleDue(updated);
    await this.tell([e.requestedById], 'blacklist_decision', updated, 'approved', {
      decision: 'APPROVED',
    });
    return this.get(id, user);
  }

  async reject(id: string, dto: DecisionNoteDto, user: AuthUser) {
    const approverId = this.employee(user);
    const e = await this.load(user, id);
    BLACKLIST_MACHINE.next(e.status, 'reject');
    const req = await this.pendingRequest(id, 'BLACKLIST');
    await this.assertMayDecide(user, 'BLACKLIST', e.requestedById);
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.blacklistEntry.updateMany({
        where: { id, status: 'REQUESTED' },
        data: { status: 'REJECTED', approvedById: approverId },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT');
      await this.decide(tx, req.id, approverId, 'REJECTED', dto.note);
      const u = await tx.blacklistEntry.findUniqueOrThrow({ where: { id } });
      await this.record(tx, u, 'REJECT', 'reject', 'REQUESTED', 'REJECTED', { reason: dto.note });
      return u;
    });
    await this.tell([e.requestedById], 'blacklist_decision', updated, 'rejected', {
      decision: 'REJECTED',
    });
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ reinstatement

  async requestReinstatement(id: string, dto: ReinstatementRequestDto, user: AuthUser) {
    const requesterId = this.employee(user);
    const e = await this.load(user, id);
    BLACKLIST_MACHINE.next(e.status, 'request_reinstatement');
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.blacklistEntry.updateMany({
        where: { id, status: 'ACTIVE' },
        data: { status: 'REINSTATEMENT_REQUESTED' },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT');
      await tx.approvalRequest.create({
        data: {
          type: 'BLACKLIST_LIFT',
          entityType: 'BlacklistEntry',
          entityId: id,
          requestedById: requesterId,
          reason: dto.reason,
          createdBy: user.id,
        },
      });
      const u = await tx.blacklistEntry.findUniqueOrThrow({ where: { id } });
      await this.record(
        tx,
        u,
        'UPDATE',
        'request_reinstatement',
        'ACTIVE',
        'REINSTATEMENT_REQUESTED',
        { reason: dto.reason },
      );
      return u;
    });
    await this.tell(
      await this.approverFor(requesterId, 'BLACKLIST_LIFT'),
      'approval_requested',
      updated,
      'lift_requested',
      { lift: true },
    );
    return this.get(id, user);
  }

  async reinstate(id: string, dto: ApproveBlacklistDto, user: AuthUser) {
    return this.decideLift(id, 'reinstate', dto.note, user);
  }

  async rejectReinstatement(id: string, dto: DecisionNoteDto, user: AuthUser) {
    return this.decideLift(id, 'reject_reinstatement', dto.note, user);
  }

  private async decideLift(
    id: string,
    action: Extract<BlacklistAction, 'reinstate' | 'reject_reinstatement'>,
    note: string | undefined,
    user: AuthUser,
  ) {
    const approverId = this.employee(user);
    const e = await this.load(user, id);
    const to = BLACKLIST_MACHINE.next(e.status, action);
    const req = await this.pendingRequest(id, 'BLACKLIST_LIFT');
    await this.assertMayDecide(user, 'BLACKLIST_LIFT', req.requestedById);
    const approve = action === 'reinstate';
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.blacklistEntry.updateMany({
        where: { id, status: 'REINSTATEMENT_REQUESTED' },
        data: approve
          ? { status: to, active: false, liftedAt: new Date(), liftedBy: approverId }
          : { status: to },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT');
      await this.decide(tx, req.id, approverId, approve ? 'APPROVED' : 'REJECTED', note);
      const u = await tx.blacklistEntry.findUniqueOrThrow({ where: { id } });
      await this.syncVendorStatus(tx, u);
      await this.record(
        tx,
        u,
        approve ? 'APPROVE' : 'REJECT',
        action,
        'REINSTATEMENT_REQUESTED',
        to,
        { reason: note },
      );
      return u;
    });
    await this.tell([req.requestedById], 'blacklist_decision', updated, `lift_${action}`, {
      decision: approve ? 'REINSTATED' : 'REINSTATEMENT_REJECTED',
    });
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ scheduled activation / expiry

  /** Job handler (`blacklist-effective`): re-reads the entry, then activates it or lets a suspension expire. Idempotent. */
  async applyDue(entryId: string, now = new Date()): Promise<'ACTIVATED' | 'EXPIRED' | 'NOOP'> {
    const e = await this.prisma.blacklistEntry.findUnique({ where: { id: entryId } });
    if (!e) return 'NOOP';
    let action: BlacklistAction | null = null;
    if (e.status === 'APPROVED_SCHEDULED' && e.effectiveFrom <= now) action = 'activate';
    else if (BLOCKING.includes(e.status) && e.until && e.until <= now) action = 'expire';
    if (!action) return 'NOOP';
    const to = BLACKLIST_MACHINE.next(e.status, action);
    const done = await this.prisma.$transaction(async (tx) => {
      const r = await tx.blacklistEntry.updateMany({
        where: { id: e.id, status: e.status },
        data: { status: to, active: to === 'ACTIVE' },
      });
      if (!r.count) return false;
      const u = await tx.blacklistEntry.findUniqueOrThrow({ where: { id: e.id } });
      await this.syncVendorStatus(tx, u);
      await this.record(tx, u, 'UPDATE', action, e.status, to, { system: true });
      return true;
    });
    if (!done) return 'NOOP';
    if (action === 'activate' && e.until) await this.scheduleDue({ ...e, status: to });
    await this.tell([e.requestedById], 'blacklist_decision', e, `system_${action}`, {
      decision: to,
    });
    return action === 'activate' ? 'ACTIVATED' : 'EXPIRED';
  }
}
