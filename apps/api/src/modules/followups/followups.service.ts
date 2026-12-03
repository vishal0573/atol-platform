import { Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FollowUpKind, Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { nextWorkingStart } from '../org/domain/working-hours';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { TimersService } from '../requirements/timers.service';
import type {
  CreateFollowUpDto,
  FollowUpListQueryDto,
  UpdateFollowUpDto,
} from './dto/followups.dto';

/** A follow-up belongs to its owner's branch; OWN / TEAM scopes use the owner (ATOL-616). */
registerScopeRule('FollowUp', { branch: 'owner.homeBranchId', owner: 'ownerId' });

const INCLUDE = {
  owner: { select: { id: true, name: true, homeBranchId: true } },
  client: { select: { id: true, name: true } },
  enquiry: { select: { id: true, number: true } },
} satisfies Prisma.FollowUpInclude;
type Row = Prisma.FollowUpGetPayload<{ include: typeof INCLUDE }>;

const OVERDUE_GRACE_MIN = 60;
const TICK_MS = 6 * 3_600_000;

export interface FollowUpInput {
  ownerEmployeeId: string;
  kind: FollowUpKind;
  dueAt: Date;
  note?: string;
  clientId?: string;
  enquiryId?: string;
  source: string;
  actorId?: string;
}

@Injectable()
export class FollowupsService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(FollowupsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly timers: TimersService,
    private readonly calendars: WorkingCalendarService,
    private readonly cls: ClsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    this.timers.register('followup-remind', (p) =>
      this.cls.run(() => this.remind(String(p['id']), Number(p['dueMs']))),
    );
    this.timers.register('followup-overdue', (p) =>
      this.cls.run(() => this.overdue(String(p['id']), Number(p['dueMs']))),
    );
    this.timers.register('renewal-tick', () =>
      this.cls.run(() => this.createRenewals().then(() => undefined)),
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    await this.timers.scheduleRepeat('renewal-tick', 'renewal-tick', TICK_MS);
  }

  private view(r: Row) {
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      dueAt: r.dueAt,
      note: r.note,
      source: r.source,
      owner: { id: r.owner.id, name: r.owner.name },
      client: r.client,
      enquiry: r.enquiry,
      completedAt: r.completedAt,
    };
  }

  private async load(user: AuthUser, id: string) {
    return this.scope.requireVisible(
      user,
      'FollowUp',
      (where) => this.prisma.followUp.findFirst({ where, include: INCLUDE }),
      { id },
    );
  }

  private async userIds(employeeIds: (string | null | undefined)[]): Promise<string[]> {
    const ids = employeeIds.filter((x): x is string => !!x);
    if (!ids.length) return [];
    const rows = await this.prisma.user.findMany({
      where: { employeeId: { in: ids }, status: 'ACTIVE' },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** When a reminder at `at` may fire: as asked, or the next working start of the owner's branch. */
  async fireTime(at: Date, branchId: string | null | undefined): Promise<Date> {
    const rule = await this.settings.get('followups.reminder');
    if (!rule.respectWorkingHours || !branchId) return at;
    try {
      const cal = await this.calendars.forBranch(branchId);
      return nextWorkingStart(cal, at) ?? at;
    } catch {
      return at;
    }
  }

  private async schedule(f: {
    id: string;
    kind: FollowUpKind;
    dueAt: Date;
    branchId: string | null;
  }) {
    const rule = await this.settings.get('followups.reminder');
    const dueMs = f.dueAt.getTime();
    const lead = f.kind === 'PROMISED_RATE' ? rule.promiseLeadMin * 60_000 : 0;
    const remindAt = await this.fireTime(new Date(Math.max(dueMs - lead, Date.now())), f.branchId);
    await this.timers.schedule(
      'followup-remind',
      { id: f.id, dueMs },
      `fu-remind-${f.id}-${dueMs}`,
      remindAt,
    );
    const overdueAt = await this.fireTime(new Date(dueMs + OVERDUE_GRACE_MIN * 60_000), f.branchId);
    await this.timers.schedule(
      'followup-overdue',
      { id: f.id, dueMs },
      `fu-over-${f.id}-${dueMs}`,
      overdueAt,
    );
  }

  /** Shared by the API, the renewal job and confirmed promises (AI extras). */
  async createFor(i: FollowUpInput) {
    const owner = await this.prisma.employee.findUnique({
      where: { id: i.ownerEmployeeId },
      select: { homeBranchId: true },
    });
    const row = await this.prisma.followUp.create({
      data: {
        ownerId: i.ownerEmployeeId,
        kind: i.kind,
        dueAt: i.dueAt,
        note: i.note,
        clientId: i.clientId,
        enquiryId: i.enquiryId,
        source: i.source,
        createdBy: i.actorId,
      },
      include: INCLUDE,
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'FollowUp',
      entityId: row.id,
      actorId: i.actorId,
      branchId: owner?.homeBranchId,
      after: { kind: row.kind, dueAt: row.dueAt, source: row.source, ownerId: row.ownerId },
    });
    await this.schedule({
      id: row.id,
      kind: row.kind,
      dueAt: row.dueAt,
      branchId: owner?.homeBranchId ?? null,
    });
    return row;
  }

  async create(dto: CreateFollowUpDto, user: AuthUser) {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    const dueAt = new Date(dto.dueAt);
    if (dueAt.getTime() < Date.now() - 60_000 && !dto.confirmPast)
      throw new AppException('CONFIRMATION_REQUIRED', { reason: 'DUE_IN_PAST' });
    let ownerEmployeeId = user.employeeId;
    if (dto.ownerId && dto.ownerId !== user.employeeId) {
      const e = await this.scope.requireVisible(
        user,
        'Employee',
        (where) => this.prisma.employee.findFirst({ where, select: { id: true } }),
        { id: dto.ownerId, deletedAt: null },
      );
      ownerEmployeeId = e.id;
    }
    let clientId = dto.clientId;
    if (clientId) {
      const c = await this.scope.requireVisible(
        user,
        'Client',
        (where) => this.prisma.client.findFirst({ where, select: { id: true } }),
        { id: clientId },
      );
      clientId = c.id;
    }
    let enquiryId = dto.enquiryId;
    if (enquiryId) {
      const e = await this.scope.requireVisible(
        user,
        'Enquiry',
        (where) => this.prisma.enquiry.findFirst({ where, select: { id: true, clientId: true } }),
        { id: enquiryId },
      );
      enquiryId = e.id;
      clientId ??= e.clientId;
    }
    const row = await this.createFor({
      ownerEmployeeId,
      kind: dto.kind,
      dueAt,
      note: dto.note,
      clientId,
      enquiryId,
      source: 'MANUAL',
      actorId: user.id,
    });
    return this.view(row);
  }

  async list(q: FollowUpListQueryDto, user: AuthUser) {
    const filters: Prisma.FollowUpWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.clientId ? { clientId: q.clientId } : {}),
      ...(q.mine && user.employeeId
        ? { ownerId: user.employeeId }
        : q.ownerId
          ? { ownerId: q.ownerId }
          : {}),
      ...(q.from || q.to
        ? {
            dueAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
    };
    const where = await this.scope.scoped<Prisma.FollowUpWhereInput>(user, 'FollowUp', filters);
    return paginate(q, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.followUp.findMany({
          where,
          skip,
          take,
          include: INCLUDE,
          orderBy: { dueAt: 'asc' },
        }),
        this.prisma.followUp.count({ where }),
      ]);
      return [rows.map((r) => this.view(r)), total] as const;
    });
  }

  async get(id: string, user: AuthUser) {
    return this.view(await this.load(user, id));
  }

  async update(id: string, dto: UpdateFollowUpDto, user: AuthUser) {
    const before = await this.load(user, id);
    if (before.status !== 'OPEN') throw new AppException('INVALID_STATE_TRANSITION');
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : undefined;
    if (dueAt && dueAt.getTime() < Date.now() - 60_000 && !dto.confirmPast)
      throw new AppException('CONFIRMATION_REQUIRED', { reason: 'DUE_IN_PAST' });
    const moved = !!dueAt && dueAt.getTime() !== before.dueAt.getTime();
    const row = await this.prisma.followUp.update({
      where: { id },
      data: {
        ...(dto.note !== undefined ? { note: dto.note } : {}),
        ...(moved ? { dueAt, remindedAt: null, overdueNotifiedAt: null } : {}),
      },
      include: INCLUDE,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'FollowUp',
      entityId: id,
      actorId: user.id,
      branchId: row.owner.homeBranchId,
      before: { dueAt: before.dueAt, note: before.note },
      after: { dueAt: row.dueAt, note: row.note },
    });
    if (moved)
      await this.schedule({
        id,
        kind: row.kind,
        dueAt: row.dueAt,
        branchId: row.owner.homeBranchId,
      });
    return this.view(row);
  }

  private async close(
    id: string,
    status: 'DONE' | 'CANCELLED',
    note: string | undefined,
    user: AuthUser,
  ) {
    const before = await this.load(user, id);
    // idempotent: closing a closed follow-up returns it unchanged
    if (before.status === status) return this.view(before);
    if (before.status !== 'OPEN' && before.status !== 'MISSED')
      throw new AppException('INVALID_STATE_TRANSITION');
    const row = await this.prisma.followUp.update({
      where: { id },
      data: { status, completedAt: new Date(), ...(note ? { note } : {}) },
      include: INCLUDE,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'FollowUp',
      entityId: id,
      actorId: user.id,
      branchId: row.owner.homeBranchId,
      before: { status: before.status },
      after: { status },
    });
    return this.view(row);
  }

  done(id: string, note: string | undefined, user: AuthUser) {
    return this.close(id, 'DONE', note, user);
  }

  cancel(id: string, user: AuthUser) {
    return this.close(id, 'CANCELLED', undefined, user);
  }

  // ------------------------------------------------------------------ jobs (idempotent, re-read before acting)

  async remind(id: string, dueMs: number): Promise<void> {
    const f = await this.prisma.followUp.findUnique({ where: { id }, include: INCLUDE });
    if (!f || f.status !== 'OPEN' || f.remindedAt || f.dueAt.getTime() !== dueMs) return;
    const claimed = await this.prisma.followUp.updateMany({
      where: { id, remindedAt: null, status: 'OPEN' },
      data: { remindedAt: new Date() },
    });
    if (!claimed.count) return;
    await this.notifications.notify(
      { userIds: await this.userIds([f.ownerId]) },
      {
        type: 'followup.due',
        titleKey: 'notif.followup.due.title',
        bodyKey: 'notif.followup.due.body',
        params: { note: f.note ?? f.client?.name ?? f.kind },
        entityType: 'FollowUp',
        entityId: id,
        deepLink: `/follow-ups/${id}`,
        dedupeKey: `fu-due:${id}:${dueMs}`,
      },
    );
  }

  async overdue(id: string, dueMs: number): Promise<void> {
    const f = await this.prisma.followUp.findUnique({ where: { id }, include: INCLUDE });
    if (!f || f.status !== 'OPEN' || f.overdueNotifiedAt || f.dueAt.getTime() !== dueMs) return;
    const claimed = await this.prisma.followUp.updateMany({
      where: { id, overdueNotifiedAt: null, status: 'OPEN' },
      data: { overdueNotifiedAt: new Date(), status: 'MISSED' },
    });
    if (!claimed.count) return;
    const mgr = await this.prisma.employee.findUnique({
      where: { id: f.ownerId },
      select: { managerId: true },
    });
    await this.notifications.notify(
      { userIds: await this.userIds([f.ownerId, mgr?.managerId]) },
      {
        type: 'followup.overdue',
        titleKey: 'notif.followup.overdue.title',
        bodyKey: 'notif.followup.overdue.body',
        params: { owner: f.owner.name, note: f.note ?? f.kind },
        severity: 'WARN',
        entityType: 'FollowUp',
        entityId: id,
        deepLink: `/follow-ups/${id}`,
        dedupeKey: `fu-over:${id}:${dueMs}`,
      },
    );
  }

  /** Contracts that end within `renewalDays` get one renewal follow-up for the enquiry owner (never twice). */
  async createRenewals(now = new Date()): Promise<number> {
    const { renewalDays } = await this.settings.get('followups.reminder');
    const rows = await this.prisma.enquiry.findMany({
      where: {
        deletedAt: null,
        contractStartOn: { not: null },
        contractMonths: { not: null },
        status: { in: ['CLOSED_WON', 'CONVERTED'] },
        followUps: { none: { kind: 'CONTRACT_RENEWAL' } },
      },
      take: 500,
      select: {
        id: true,
        number: true,
        ownerId: true,
        clientId: true,
        contractStartOn: true,
        contractMonths: true,
        client: { select: { name: true } },
      },
    });
    let created = 0;
    for (const e of rows) {
      const end = new Date(e.contractStartOn as Date);
      end.setUTCMonth(end.getUTCMonth() + (e.contractMonths as number));
      if (
        end.getTime() - now.getTime() > renewalDays * 86_400_000 ||
        end.getTime() < now.getTime() - 86_400_000
      )
        continue;
      const exists = await this.prisma.followUp.count({
        where: { enquiryId: e.id, kind: 'CONTRACT_RENEWAL' },
      });
      if (exists) continue;
      const f = await this.createFor({
        ownerEmployeeId: e.ownerId,
        kind: 'CONTRACT_RENEWAL',
        dueAt: now,
        note: `${e.number} ${e.client.name} ends ${end.toISOString().slice(0, 10)}`,
        clientId: e.clientId,
        enquiryId: e.id,
        source: 'RENEWAL',
      });
      created++;
      await this.notifications.notify(
        { userIds: await this.userIds([e.ownerId]) },
        {
          type: 'followup.due',
          titleKey: 'notif.followup.renewal.title',
          bodyKey: 'notif.followup.renewal.body',
          params: { number: e.number, client: e.client.name, date: end.toISOString().slice(0, 10) },
          entityType: 'FollowUp',
          entityId: f.id,
          dedupeKey: `fu-renew:${e.id}`,
        },
      );
    }
    if (created) this.logger.log(`renewal follow-ups created: ${created}`);
    return created;
  }
}
