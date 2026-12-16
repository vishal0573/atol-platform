import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CargoClass, EnquiryStatus, LoadType, Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../../common/auth-user';
import { cargoDimensionsFor } from '../../common/cargo/cargo-rules';
import { keepStoredCargo } from './domain/enquiry.rules';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { assertFieldGroup } from '../../common/field-mask';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService, registerScopeRule } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { PlacementsService } from '../placements/placements.service';
import { PLACEMENT_INCLUDE, presentPlacement } from '../placements/placement-view';
import {
  DistributionService,
  RecipientDraft,
  RequirementDescriptor,
} from '../requirements/distribution.service';
import {
  enquiryTimerKind,
  rateLimitKind,
  vendorsAllowed,
} from '../requirements/domain/distribution-rules';
import { dueAfter, jobIds, shiftDueForPause } from '../requirements/domain/timer-math';
import { checkVersion, fieldError, requireReason } from '../requirements/guards';
import { NotificationsService } from '../notifications/notifications.service';
import { ApprovalWorkflow } from '../approvals/approval-workflow.service';
import { NumberingService } from '../requirements/numbering.service';
import { plain } from '../requirements/plain';
import { RequirementAccess, isApprover } from '../requirements/requirement-access.service';
import { RequirementAudit } from '../requirements/requirement-audit.service';
import { RequirementClock } from '../requirements/requirement-clock.service';
import { RequirementEvents } from '../requirements/requirement-events.service';
import { TimersService } from '../requirements/timers.service';
import { TasksService } from '../tasks/tasks.service';
import {
  AddRecipientsDto,
  CancelEnquiryDto,
  CloseEnquiryDto,
  ConvertEnquiryDto,
  CreateEnquiryDto,
  DuplicateCheckDto,
  EnquiryLineDto,
  EnquiryListQueryDto,
  ExtendDeadlineDto,
  FunnelQueryDto,
  PauseDto,
  PostEnquiryDto,
  RateSentDto,
  ReopenDto,
  ScheduleEnquiryDto,
  UpdateEnquiryDto,
} from './dto/enquiries.dto';
import {
  DUPLICATE_EXCLUDED,
  EDITABLE_STATUSES,
  ENQUIRY_MACHINE,
  EnquiryAction,
  OPEN_STATUSES,
} from './domain/enquiry.machine';
import { EnquiryAttachmentsService } from './enquiry-attachments.service';
import { copyFields } from './domain/enquiry.copy';
import { DupLine, duplicateProbes, duplicateWindow } from './domain/enquiry.duplicates';
import {
  contractMonthsOf,
  remainingQty,
  validateEnquiryShape,
  validatePostable,
} from './domain/enquiry.rules';
import { ENQUIRY_INCLUDE, EnquiryRow, convertedByLine, presentEnquiry } from './enquiry-view';
import { LIST_CAP } from '../../common/dto/query-caps';
import { ListOptionsService } from '../masters/list-options.service';

registerScopeRule('Enquiry', { branch: 'branchId', owner: 'ownerId' });

export interface DuplicateItem {
  id: string;
  number: string;
  status: EnquiryStatus;
  owner: { id: string; name: string };
}

const NIL = '00000000-0000-0000-0000-000000000000';
const FLAGGED: Prisma.EnquiryWhereInput = {
  OR: [{ status: 'RATE_NOT_UPDATED' }, { rateSentLate: true }],
};

interface MoveOptions {
  patch?: Prisma.EnquiryUncheckedUpdateManyInput;
  wanted?: EnquiryStatus;
  reason?: string;
  data?: Record<string, unknown>;
  system?: boolean;
}

/** Enquiries (M03): create, edit, post/schedule, pause/extend, rate sent, close/reopen, convert, timers. */
@Injectable()
export class EnquiriesService implements OnModuleInit {
  private readonly logger = new Logger(EnquiriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly access: RequirementAccess,
    private readonly settings: SettingsService,
    private readonly numbering: NumberingService,
    private readonly distribution: DistributionService,
    private readonly audit: RequirementAudit,
    private readonly events: RequirementEvents,
    private readonly clock: RequirementClock,
    private readonly timers: TimersService,
    private readonly placements: PlacementsService,
    private readonly cls: ClsService,
    private readonly options: ListOptionsService,
    private readonly tasks: TasksService,
    private readonly attachments: EnquiryAttachmentsService,
    private readonly approvals: ApprovalWorkflow,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    const run = (fn: () => Promise<unknown>) => this.cls.run(async () => void (await fn()));
    this.timers.register('scheduled-post', (p) =>
      run(() => this.onScheduledPost(String(p['enquiryId']), String(p['at']))),
    );
    this.timers.register('quote-deadline', (p) =>
      run(() => this.onQuoteDeadline(String(p['id']), String(p['dueAt']))),
    );
    this.timers.register('enquiry-expire', (p) =>
      run(() => this.onExpire(String(p['enquiryId']), String(p['dueAt']))),
    );
    this.timers.register('rate-not-updated', (p) =>
      run(() => this.onRateNotUpdated(String(p['enquiryId']), String(p['dueAt']))),
    );
  }

  // ------------------------------------------------------------------ helpers

  private employeeOf(user: AuthUser): string {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    return user.employeeId;
  }

  load(id: string): Promise<EnquiryRow> {
    return this.prisma.enquiry
      .findFirst({ where: { id, deletedAt: null }, include: ENQUIRY_INCLUDE })
      .then((e) => {
        if (!e) throw new AppException('NOT_FOUND');
        return e;
      });
  }

  loadVisible(user: AuthUser, id: string): Promise<EnquiryRow> {
    return this.access.require(
      user,
      'Enquiry',
      (where) =>
        this.prisma.enquiry.findFirst({
          where,
          include: ENQUIRY_INCLUDE,
        }) as Promise<EnquiryRow | null>,
      { id, deletedAt: null },
    );
  }

  /** For writes: the owning scope only (a recipient branch gets 403, not visible gets 404). */
  loadWritable(user: AuthUser, id: string): Promise<EnquiryRow> {
    return this.access.requireWritable(
      user,
      'Enquiry',
      (where) =>
        this.prisma.enquiry.findFirst({
          where,
          include: ENQUIRY_INCLUDE,
        }) as Promise<EnquiryRow | null>,
      { id, deletedAt: null },
    );
  }

  private descriptor(e: EnquiryRow): RequirementDescriptor {
    return {
      kind: 'ENQUIRY',
      id: e.id,
      number: e.number,
      version: e.version,
      type: e.type,
      duration: e.duration,
      priority: e.priority,
      branchId: e.branchId,
      legs: e.enquiryLines.map((l) => ({
        routeId: l.routeId,
        vehicleTypeId: l.vehicleTypeId,
        loadingAt: l.loadingAt ?? new Date(),
      })),
    };
  }

  private emit(
    event: 'requirement.created' | 'requirement.updated' | 'requirement.status',
    e: {
      id: string;
      number: string;
      status: string;
      version: number;
      branchId: string;
      type: string;
      duration: string;
    },
  ) {
    return this.events.emit(event, {
      kind: 'enquiry',
      id: e.id,
      number: e.number,
      status: e.status,
      version: e.version,
      branchId: e.branchId,
      vendorVisible: vendorsAllowed(e.type as never, e.duration as never),
    });
  }

  private async activeRecipientIds(enquiryId: string): Promise<string[]> {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: { enquiryId, deliveryStatus: { not: 'SUPPRESSED' } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** The one place a status changes: machine check, optimistic lock, audit row. */
  private async move(
    e: { id: string; number: string; status: EnquiryStatus; version: number; branchId: string },
    action: EnquiryAction,
    opts: MoveOptions = {},
    tx?: Prisma.TransactionClient,
  ) {
    const to = ENQUIRY_MACHINE.next(e.status, action, opts.wanted);
    const body = async (t: Prisma.TransactionClient) => {
      const r = await t.enquiry.updateMany({
        where: { id: e.id, version: e.version, status: e.status },
        data: { ...(opts.patch ?? {}), status: to, version: { increment: 1 } },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: e.version });
      await this.audit.transition(t, {
        entity: 'Enquiry',
        id: e.id,
        branchId: e.branchId,
        from: e.status,
        to,
        action,
        reason: opts.reason,
        system: opts.system,
        data: opts.data,
      });
      return t.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    };
    return tx ? body(tx) : this.prisma.$transaction(body);
  }

  // ------------------------------------------------------------------ clocks (BullMQ delayed jobs)

  private async cancelClocks(e: {
    id: string;
    quoteDeadlineAt: Date | null;
    rateDueAt: Date | null;
    scheduledFor: Date | null;
  }) {
    const jobs: string[] = [];
    if (e.quoteDeadlineAt) {
      jobs.push(jobIds.quoteDeadline('enquiry', e.id, e.quoteDeadlineAt));
      jobs.push(jobIds.enquiryExpire(e.id, e.quoteDeadlineAt));
    }
    if (e.rateDueAt) jobs.push(jobIds.rateNotUpdated(e.id, e.rateDueAt));
    if (e.scheduledFor) jobs.push(jobIds.scheduledPost(e.id, e.scheduledFor));
    await Promise.all(jobs.map((j) => this.timers.cancel(j)));
  }

  /** Schedules whatever clocks the current status needs. Payloads carry the due time so stale jobs exit quietly. */
  private async scheduleClocks(e: EnquiryRow | Prisma.EnquiryGetPayload<object>) {
    if (e.status === 'SCHEDULED' && e.scheduledFor) {
      await this.timers.schedule(
        'scheduled-post',
        { enquiryId: e.id, at: e.scheduledFor.toISOString() },
        jobIds.scheduledPost(e.id, e.scheduledFor),
        e.scheduledFor,
      );
    }
    if (e.quoteDeadlineAt && (e.status === 'POSTED' || e.status === 'QUOTING')) {
      await this.timers.schedule(
        'quote-deadline',
        { kind: 'enquiry', id: e.id, dueAt: e.quoteDeadlineAt.toISOString() },
        jobIds.quoteDeadline('enquiry', e.id, e.quoteDeadlineAt),
        e.quoteDeadlineAt,
      );
    }
    if (e.quoteDeadlineAt && e.status === 'POSTED') {
      const grace = await this.settings.get('timers.enquiry.expireGraceMin', {
        branchId: e.branchId,
      });
      const at = new Date(e.quoteDeadlineAt.getTime() + grace * 60_000);
      await this.timers.schedule(
        'enquiry-expire',
        { enquiryId: e.id, dueAt: e.quoteDeadlineAt.toISOString() },
        jobIds.enquiryExpire(e.id, e.quoteDeadlineAt),
        at,
      );
    }
    if (
      e.rateDueAt &&
      !e.rateSentAt &&
      (e.status === 'QUOTING' || e.status === 'UNDER_EVALUATION')
    ) {
      await this.timers.schedule(
        'rate-not-updated',
        { enquiryId: e.id, dueAt: e.rateDueAt.toISOString() },
        jobIds.rateNotUpdated(e.id, e.rateDueAt),
        e.rateDueAt,
      );
    }
  }

  /** Rate-not-updated due date: first quote + limit (4 h immediate / 24 h large), in branch working time (Q-24). */
  async rateDueFor(
    e: { type: EnquiryRow['type']; duration: EnquiryRow['duration']; branchId: string },
    from: Date,
  ): Promise<Date> {
    const limit = await this.settings.get(
      `timers.rateNotUpdated.${rateLimitKind(e.type, e.duration)}`,
      {
        branchId: e.branchId,
      },
    );
    return this.clock.due(e.branchId, from, limit.limitMin, limit.respectWorkingHours);
  }

  /**
   * Hook for the quotes module (S4): called when a quote is stored. First quote moves POSTED -> QUOTING, stamps
   * `first_quote_at` and starts the rate-not-updated clock. Safe to call for every quote.
   */
  async onQuoteReceived(enquiryId: string, at: Date = new Date()): Promise<void> {
    const e = await this.prisma.enquiry.findUnique({ where: { id: enquiryId } });
    if (!e || e.firstQuoteAt) return;
    const rateDueAt = await this.rateDueFor(e, at);
    const patch = { firstQuoteAt: at, rateDueAt };
    let next: Prisma.EnquiryGetPayload<object>;
    if (ENQUIRY_MACHINE.can(e.status, 'first_quote')) {
      next = await this.move(e, 'first_quote', { patch, system: true, data: { rateDueAt } });
    } else if (['UNDER_EVALUATION', 'PAUSED'].includes(e.status)) {
      next = await this.prisma.enquiry.update({ where: { id: e.id }, data: patch });
    } else return;
    await this.scheduleClocks(next);
    await this.emit('requirement.status', next);
  }

  /** Hook for the quotes module: a quote was selected, so the evaluation has started (POSTED/QUOTING -> UNDER_EVALUATION). */
  async onQuoteSelected(enquiryId: string): Promise<void> {
    const e = await this.prisma.enquiry.findUnique({ where: { id: enquiryId } });
    if (!e || !ENQUIRY_MACHINE.can(e.status, 'review')) return;
    const next = await this.move(e, 'review', { system: true, data: { reason: 'quote_selected' } });
    await this.emit('requirement.status', next);
  }

  // ------------------------------------------------------------------ create / edit

  private lineData(l: EnquiryLineDto, i: number, existingTarget?: bigint | null) {
    return {
      routeId: l.routeId,
      vehicleTypeId: l.vehicleTypeId,
      qty: l.qty,
      material: l.material ?? null,
      weightT: l.weightT ?? null,
      loadType: l.loadType ?? LoadType.FTL,
      cargoClass: l.cargoClass ?? CargoClass.STANDARD,
      ...cargoDimensionsFor(l.cargoClass, l),
      loadingAt: l.loadingAt ? new Date(l.loadingAt) : null,
      specialNeeds: l.specialNeeds ?? null,
      stops: (l.stops ?? undefined) as Prisma.InputJsonValue | undefined,
      targetRatePaise:
        l.targetRatePaise !== undefined ? l.targetRatePaise : (existingTarget ?? null),
      lineNo: i + 1,
    };
  }

  private async assertRefs(
    clientId: string | undefined,
    contactId: string | undefined,
    lines: EnquiryLineDto[],
  ) {
    const errs: RawFieldError[] = [];
    if (clientId) {
      const c = await this.prisma.client.findFirst({ where: { id: clientId, deletedAt: null } });
      if (!c) errs.push({ field: 'clientId', code: 'REF_NOT_FOUND' });
      else if (!c.isActive) errs.push({ field: 'clientId', code: 'REF_INACTIVE' });
      else if (contactId) {
        const cc = await this.prisma.clientContact.findFirst({
          where: { id: contactId, clientId },
        });
        if (!cc) errs.push({ field: 'clientContactId', code: 'REF_NOT_FOUND' });
      }
    }
    const routeIds = [...new Set(lines.map((l) => l.routeId))];
    const typeIds = [...new Set(lines.map((l) => l.vehicleTypeId))];
    const [routes, types] = await Promise.all([
      this.prisma.route.findMany({
        where: { id: { in: routeIds } },
        select: { id: true, isActive: true },
      }),
      this.prisma.vehicleType.findMany({
        where: { id: { in: typeIds } },
        select: { id: true, isActive: true },
      }),
    ]);
    lines.forEach((l, i) => {
      const r = routes.find((x) => x.id === l.routeId);
      if (!r) errs.push({ field: `lines.${i}.routeId`, code: 'REF_NOT_FOUND' });
      else if (!r.isActive) errs.push({ field: `lines.${i}.routeId`, code: 'REF_INACTIVE' });
      const t = types.find((x) => x.id === l.vehicleTypeId);
      if (!t) errs.push({ field: `lines.${i}.vehicleTypeId`, code: 'REF_NOT_FOUND' });
      else if (!t.isActive) errs.push({ field: `lines.${i}.vehicleTypeId`, code: 'REF_INACTIVE' });
    });
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
  }

  async create(dto: CreateEnquiryDto, user: AuthUser) {
    const ownerId = this.employeeOf(user);
    const emp = await this.prisma.employee.findUnique({
      where: { id: ownerId },
      select: { homeBranchId: true },
    });
    const branchId = dto.branchId ?? emp?.homeBranchId;
    if (!branchId) throw fieldError('branchId', 'REQUIRED');
    this.scope.assertBranch(user, branchId);
    const lines = dto.lines ?? [];
    lines.forEach((l, i) => {
      if (l.targetRatePaise !== undefined)
        assertFieldGroup(user, 'client_rate', `lines.${i}.targetRatePaise`);
    });
    const duration = dto.duration ?? 'IMMEDIATE';
    const errs = validateEnquiryShape({ type: dto.type, duration, lines, contract: dto.contract });
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    await this.assertRefs(dto.clientId, dto.clientContactId, lines);

    const now = new Date();
    const postAt = dto.schedule ? new Date(dto.schedule.postAt) : null;
    if (postAt) this.assertScheduleTime(postAt, lines, now);

    const number = await this.numbering.next('ENQ');
    const created = await this.prisma.$transaction(async (tx) => {
      const e = await tx.enquiry.create({
        data: {
          number,
          type: dto.type,
          duration,
          priority: dto.priority ?? 'NORMAL',
          clientId: dto.clientId,
          clientContactId: dto.clientContactId,
          branchId,
          ownerId,
          sourceEmailThreadId: dto.sourceEmailThreadId,
          quoteDeadlineAt: dto.quoteDeadlineAt ? new Date(dto.quoteDeadlineAt) : null,
          contractMonths:
            dto.type === 'CONTRACT' ? contractMonthsOf(duration, dto.contract?.months) : null,
          contractMonthlyQty: dto.contract?.monthlyQty,
          contractStartOn: dto.contract?.startOn ? new Date(dto.contract.startOn) : null,
          remarks: dto.remarks,
          internalRemarks: dto.internalRemarks,
          createdBy: user.id,
          enquiryLines: {
            create: lines.map((l, i) => ({ ...this.lineData(l, i), createdBy: user.id })),
          },
        },
      });
      await this.attachments.claim(tx, e.id, dto.attachmentFileIds, user);
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id: e.id,
        branchId,
        to: 'DRAFT',
        action: 'create',
        kind: 'CREATE',
        data: { number, type: dto.type, lines: lines.length },
      });
      if (postAt) {
        return this.move(e, 'schedule', { patch: { scheduledFor: postAt }, data: { postAt } }, tx);
      }
      return e;
    });
    if (postAt) await this.scheduleClocks(created);
    await this.emit('requirement.created', created);
    return presentEnquiry(await this.load(created.id));
  }

  private assertScheduleTime(
    postAt: Date,
    lines: { loadingAt?: Date | string | null }[],
    now: Date,
  ) {
    if (postAt <= now) throw fieldError('postAt', 'SCHEDULE_NOT_FUTURE');
    const loading = lines
      .map((l) => (l.loadingAt ? new Date(l.loadingAt).getTime() : NaN))
      .filter((n) => !Number.isNaN(n));
    if (loading.length && postAt.getTime() >= Math.min(...loading)) {
      throw fieldError('postAt', 'SCHEDULE_AFTER_LOADING');
    }
  }

  async update(id: string, dto: UpdateEnquiryDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    const provided = dto.version ?? ifMatch;
    if (provided === undefined) throw fieldError('version', 'REQUIRED');
    checkVersion(e.version, provided);

    const remarksOnly = Object.keys(dto).every((k) =>
      ['version', 'remarks', 'internalRemarks'].includes(k),
    );
    if (!remarksOnly && !EDITABLE_STATUSES.includes(e.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'edit',
      });
    }
    const posted = !['DRAFT', 'SCHEDULED'].includes(e.status);
    if (
      posted &&
      ((dto.type && dto.type !== e.type) || (dto.duration && dto.duration !== e.duration))
    ) {
      throw fieldError(
        dto.type && dto.type !== e.type ? 'type' : 'duration',
        'CANNOT_CHANGE_AFTER_POST',
      );
    }
    if (posted && dto.quoteDeadlineAt)
      throw fieldError('quoteDeadlineAt', 'CANNOT_CHANGE_AFTER_POST');

    const clientChanged = !!dto.clientId && dto.clientId !== e.clientId;
    if (clientChanged && e.status !== 'DRAFT')
      throw fieldError('clientId', 'CANNOT_CHANGE_AFTER_POST');

    const type = dto.type ?? e.type;
    const duration = dto.duration ?? e.duration;
    const canSeeTarget = user.fieldGroups.has('client_rate');
    dto.lines?.forEach((l, i) => {
      if (l.targetRatePaise !== undefined)
        assertFieldGroup(user, 'client_rate', `lines.${i}.targetRatePaise`);
    });
    const lines = dto.lines ?? e.enquiryLines.map((l) => ({ qty: l.qty, loadingAt: l.loadingAt }));
    const contract =
      dto.contract ??
      (e.contractMonthlyQty || e.contractStartOn
        ? {
            months: e.contractMonths ?? undefined,
            monthlyQty: e.contractMonthlyQty ?? undefined,
            startOn: e.contractStartOn?.toISOString(),
          }
        : null);
    if (!remarksOnly) {
      const errs = validateEnquiryShape({ type, duration, lines, contract });
      if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    }
    if (dto.lines) await this.assertRefs(undefined, undefined, dto.lines);
    if (clientChanged) await this.assertRefs(dto.clientId, dto.clientContactId, []);
    else if (dto.clientContactId) await this.assertRefs(e.clientId, dto.clientContactId, []);

    const before = {
      lines: e.enquiryLines.map((l) => ({
        lineNo: l.lineNo,
        routeId: l.routeId,
        vehicleTypeId: l.vehicleTypeId,
        qty: l.qty,
        loadingAt: l.loadingAt,
        targetRatePaise: l.targetRatePaise,
      })),
    };
    const signature = (
      ls: {
        routeId: string;
        vehicleTypeId: string;
        qty: number;
        loadingAt: Date | string | null;
      }[],
    ) =>
      JSON.stringify(
        ls.map((l) => [
          l.routeId,
          l.vehicleTypeId,
          l.qty,
          l.loadingAt ? new Date(l.loadingAt).getTime() : null,
        ]),
      );

    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.enquiry.updateMany({
        where: { id, version: e.version },
        data: {
          version: { increment: 1 },
          ...(dto.type ? { type } : {}),
          ...(dto.duration ? { duration } : {}),
          ...(dto.priority ? { priority: dto.priority } : {}),
          ...(clientChanged
            ? { clientId: dto.clientId, clientContactId: dto.clientContactId ?? null }
            : dto.clientContactId
              ? { clientContactId: dto.clientContactId }
              : {}),
          ...(dto.remarks !== undefined ? { remarks: dto.remarks } : {}),
          ...(dto.internalRemarks !== undefined ? { internalRemarks: dto.internalRemarks } : {}),
          ...(dto.quoteDeadlineAt ? { quoteDeadlineAt: new Date(dto.quoteDeadlineAt) } : {}),
          ...(dto.contract || dto.type || dto.duration
            ? {
                contractMonths:
                  type === 'CONTRACT'
                    ? contractMonthsOf(
                        duration,
                        dto.contract?.months ?? e.contractMonths ?? undefined,
                      )
                    : null,
                ...(dto.contract?.monthlyQty !== undefined
                  ? { contractMonthlyQty: dto.contract.monthlyQty }
                  : {}),
                ...(dto.contract?.startOn
                  ? { contractStartOn: new Date(dto.contract.startOn) }
                  : {}),
              }
            : {}),
        },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: e.version });

      if (dto.lines) {
        const old = e.enquiryLines;
        const converted = convertedByLine(e);
        for (let i = 0; i < dto.lines.length; i++) {
          const existing = old[i];
          const incoming = keepStoredCargo(dto.lines[i] as EnquiryLineDto, existing);
          const data = this.lineData(
            incoming,
            i,
            canSeeTarget ? undefined : existing?.targetRatePaise,
          );
          if (existing) {
            if (converted.has(existing.id) && incoming.qty < (converted.get(existing.id) ?? 0)) {
              throw fieldError(`lines.${i}.qty`, 'QTY_EXCEEDS_REMAINING', { remaining: 0 });
            }
            await tx.enquiryLine.update({ where: { id: existing.id }, data });
          } else {
            await tx.enquiryLine.create({ data: { ...data, enquiryId: id, createdBy: user.id } });
          }
        }
        for (const gone of old.slice(dto.lines.length)) {
          const used =
            (await tx.quote.count({ where: { enquiryLineId: gone.id } })) +
            (converted.get(gone.id) ?? 0);
          if (used) throw fieldError('lines', 'LINE_IN_USE');
          await tx.enquiryLine.delete({ where: { id: gone.id } });
        }
      }
      if (dto.attachmentFileIds) await this.attachments.claim(tx, id, dto.attachmentFileIds, user);
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id,
        branchId: e.branchId,
        from: e.status,
        to: e.status,
        action: 'edit',
        before,
        data: {
          changes: Object.keys(dto).filter((k) => k !== 'version'),
          lines: dto.lines?.length,
        },
      });
      return tx.enquiry.findUniqueOrThrow({ where: { id }, include: { enquiryLines: true } });
    });

    let suggestedRecipients: RecipientDraft[] = [];
    if (posted && dto.lines && signature(e.enquiryLines) !== signature(updated.enquiryLines)) {
      // route / vehicle / time changed: matching is recomputed; new eligible vendors are offered, not added (US-08.2)
      const fresh = await this.load(id);
      const have = new Set(
        (await this.prisma.requirementRecipient.findMany({ where: { enquiryId: id } })).map(
          (r) => `${r.kind}:${r.vendorId ?? r.branchId ?? r.employeeId}`,
        ),
      );
      suggestedRecipients = (
        await this.distribution.preview(this.descriptor(fresh), user)
      ).recipients.filter((r) => !have.has(r.key));
    }
    if (posted) {
      const quiet =
        Object.keys(dto).every((k) => ['version', 'internalRemarks', 'remarks'].includes(k)) &&
        !dto.remarks;
      const onlyRate =
        dto.lines && signature(e.enquiryLines) === signature(updated.enquiryLines) && !dto.remarks;
      if (!quiet && !onlyRate) {
        await this.distribution.notify(
          this.descriptor(await this.load(id)),
          await this.activeRecipientIds(id),
          'EDIT',
        );
      }
    }
    await this.emit('requirement.updated', updated);
    return { ...presentEnquiry(await this.load(id)), suggestedRecipients };
  }

  // ------------------------------------------------------------------ read

  async get(id: string, user: AuthUser) {
    const e = await this.loadVisible(user, id);
    const files = await this.attachments.list(id);
    return { ...presentEnquiry(e), attachments: files };
  }

  async getByNumber(number: string, user: AuthUser) {
    const e = await this.access.require(
      user,
      'Enquiry',
      (where) =>
        this.prisma.enquiry.findFirst({
          where,
          include: ENQUIRY_INCLUDE,
        }) as Promise<EnquiryRow | null>,
      { number, deletedAt: null },
    );
    return presentEnquiry(e);
  }

  private async listWhere(
    q: {
      status?: string;
      type?: string;
      branchId?: string;
      ownerId?: string;
      clientId?: string;
      from?: string;
      to?: string;
      q?: string;
      rateNotUpdated?: boolean;
    },
    user: AuthUser,
  ) {
    const and: Prisma.EnquiryWhereInput[] = [{ deletedAt: null }];
    if (q.status) and.push({ status: { in: q.status.split(',') as EnquiryStatus[] } });
    if (q.type) and.push({ type: q.type as never });
    if (q.branchId) and.push({ branchId: q.branchId });
    if (q.ownerId) and.push({ ownerId: q.ownerId });
    if (q.clientId) and.push({ clientId: q.clientId });
    if (q.from) and.push({ createdAt: { gte: new Date(q.from) } });
    if (q.to) and.push({ createdAt: { lte: new Date(q.to) } });
    if (q.rateNotUpdated !== undefined) and.push(q.rateNotUpdated ? FLAGGED : { NOT: FLAGGED });
    if (q.q) {
      and.push({
        OR: [
          { number: { contains: q.q, mode: 'insensitive' } },
          { client: { name: { contains: q.q, mode: 'insensitive' } } },
        ],
      });
    }
    return (await this.access.visible(user, 'Enquiry', { AND: and })) as Prisma.EnquiryWhereInput;
  }

  async list(q: EnquiryListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const where = await this.listWhere(q, user);
    const orderBy = parseSort(
      q.sort,
      ['createdAt', 'number', 'status', 'quoteDeadlineAt', 'postedAt', 'rateDueAt'],
      [{ createdAt: 'desc' }],
    ) as Prisma.EnquiryOrderByWithRelationInput[];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.enquiry.findMany({ where, orderBy, include: ENQUIRY_INCLUDE, ...toSkipTake(q) }),
      this.prisma.enquiry.count({ where }),
    ]);
    return toPage(
      rows.map((r) => presentEnquiry(r as EnquiryRow)),
      total,
      q,
    );
  }

  /** Funnel counts by status plus the flagged (rate not updated / sent late) population (ATOL-310). */
  async funnel(q: FunnelQueryDto, user: AuthUser) {
    const where = await this.listWhere(q, user);
    const [groups, flagged, notUpdated, sentLate] = await Promise.all([
      this.prisma.enquiry.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.enquiry.count({ where: { AND: [where, FLAGGED] } }),
      this.prisma.enquiry.count({ where: { AND: [where, { status: 'RATE_NOT_UPDATED' }] } }),
      this.prisma.enquiry.count({ where: { AND: [where, { rateSentLate: true }] } }),
    ]);
    return {
      byStatus: Object.fromEntries(groups.map((g) => [g.status, g._count._all])),
      total: groups.reduce((s, g) => s + g._count._all, 0),
      flagged: { total: flagged, rateNotUpdated: notUpdated, rateSentLate: sentLate },
    };
  }

  async timeline(id: string, user: AuthUser) {
    const e = await this.loadVisible(user, id);
    const rows = await this.prisma.auditLog.findMany({
      take: LIST_CAP,
      where: { entity: 'Enquiry', entityId: e.id },
      orderBy: { at: 'asc' },
      select: {
        id: true,
        action: true,
        before: true,
        after: true,
        reason: true,
        actorId: true,
        at: true,
      },
    });
    return { data: plain(rows) };
  }

  async duplicateCheck(dto: DuplicateCheckDto, user: AuthUser) {
    const found = await this.findDuplicates(user, dto.clientId, [
      { routeId: dto.routeId, vehicleTypeId: dto.vehicleTypeId, loadingAt: new Date(dto.date) },
    ]);
    return { data: found.items, hidden: found.hidden };
  }

  /**
   * Open enquiries of the same client with a line on the same route, vehicle type and date (M03 US-09). Detection is
   * company wide, so a duplicate in another branch still triggers the warning; only the ones inside the caller's data
   * scope are described, the rest are counted in `hidden`.
   */
  private async findDuplicates(
    user: AuthUser,
    clientId: string,
    lines: DupLine[],
    excludeId?: string,
  ): Promise<{ items: DuplicateItem[]; hidden: number; ownerIds: string[] }> {
    const probes = duplicateProbes(lines);
    if (!probes.length) return { items: [], hidden: 0, ownerIds: [] };
    const rows = await this.prisma.enquiry.findMany({
      where: {
        deletedAt: null,
        clientId,
        status: { notIn: [...DUPLICATE_EXCLUDED] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: probes.map((p) => ({
          enquiryLines: {
            some: {
              routeId: p.routeId,
              vehicleTypeId: p.vehicleTypeId,
              loadingAt: duplicateWindow(p.loadingAt),
            },
          },
        })),
      },
      select: { id: true, number: true, status: true, owner: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    if (!rows.length) return { items: [], hidden: 0, ownerIds: [] };
    const visible = await this.prisma.enquiry.findMany({
      where: (await this.access.visible(user, 'Enquiry', {
        id: { in: rows.map((r) => r.id) },
      })) as Prisma.EnquiryWhereInput,
      select: { id: true },
    });
    const seen = new Set(visible.map((v) => v.id));
    const items = rows.filter((r) => seen.has(r.id)).slice(0, 10);
    return {
      items,
      hidden: rows.length - seen.size,
      ownerIds: [...new Set(rows.map((r) => r.owner.id))],
    };
  }

  /**
   * Posting despite a duplicate warning tells the owner of each existing enquiry (US-M03-09 AC3). In-app, one item per
   * owner and new enquiry (dedupe key), never blocks or fails the post; the poster is not told about themselves.
   */
  private async tellDuplicateOwners(
    e: EnquiryRow,
    existing: DuplicateItem[],
    ownerIds: string[],
  ): Promise<void> {
    try {
      const targets = ownerIds.filter((o) => o !== e.ownerId);
      if (!targets.length) return;
      const [users, poster] = await Promise.all([
        this.prisma.user.findMany({
          where: { employeeId: { in: targets }, status: 'ACTIVE' },
          select: { id: true, employeeId: true },
        }),
        this.prisma.employee.findUnique({ where: { id: e.ownerId }, select: { name: true } }),
      ]);
      for (const u of users) {
        const mine = existing.find((d) => d.owner.id === u.employeeId);
        await this.notifications.notify(
          { userIds: [u.id] },
          {
            type: 'enquiry.duplicate_override',
            titleKey: 'notif.enquiry.duplicate_override.title',
            bodyKey: 'notif.enquiry.duplicate_override.body',
            params: {
              who: poster?.name ?? '',
              number: e.number,
              existing: mine?.number ?? existing[0]?.number ?? '',
            },
            severity: 'WARN',
            entityType: 'Enquiry',
            entityId: e.id,
            deepLink: `/enquiries/${e.id}`,
            dedupeKey: `dup:${e.id}:${u.id}`,
          },
        );
      }
    } catch (err) {
      this.logger.warn(`duplicate-override notice for ${e.number} failed: ${String(err)}`);
    }
  }

  async copy(id: string, user: AuthUser) {
    const e = await this.loadVisible(user, id);
    const ownerId = this.employeeOf(user);
    // a user who only sees it as a recipient branch copies into their own home branch
    let branchId = e.branchId;
    if (!this.scope.canAccessBranch(user, branchId)) {
      const emp = await this.prisma.employee.findUnique({
        where: { id: ownerId },
        select: { homeBranchId: true },
      });
      if (!emp?.homeBranchId) throw fieldError('branchId', 'REQUIRED');
      this.scope.assertBranch(user, emp.homeBranchId);
      branchId = emp.homeBranchId;
    }
    const f = copyFields(e, user.fieldGroups.has('client_rate'));
    const number = await this.numbering.next('ENQ');
    const created = await this.prisma.$transaction(async (tx) => {
      const copy = await tx.enquiry.create({
        data: {
          ...f.header,
          branchId,
          number,
          ownerId,
          createdBy: user.id,
          enquiryLines: { create: f.lines.map((l) => ({ ...l, createdBy: user.id })) },
        },
      });
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id: copy.id,
        branchId: copy.branchId,
        to: 'DRAFT',
        action: 'copy',
        kind: 'CREATE',
        data: { number, copiedFrom: e.number, copiedFromId: e.id },
      });
      return copy;
    });
    return presentEnquiry(await this.load(created.id));
  }

  /**
   * Throws away a draft that was never posted (the Team app's "Copy previous" makes a server draft that the
   * user may abandon). Only the person who created it, only DRAFT, only if it was never posted. The row is
   * kept (soft delete) with an audit entry, so the number is never reused.
   */
  async discardDraft(id: string, user: AuthUser) {
    const e = await this.loadWritable(user, id);
    if (e.createdBy !== user.id)
      throw new AppException('FORBIDDEN', { reason: 'NOT_DRAFT_CREATOR' });
    if (e.status !== 'DRAFT' || e.postedAt) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'discard',
      });
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.enquiry.update({ where: { id: e.id }, data: { deletedAt: now } });
      await tx.fileObject.updateMany({
        where: { entityType: 'Enquiry', entityId: e.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id: e.id,
        branchId: e.branchId,
        from: 'DRAFT',
        action: 'draft_discarded',
        data: { number: e.number },
      });
    });
    return { discarded: true };
  }

  // ------------------------------------------------------------------ post / schedule

  /** What stops a post right now (empty = postable). */
  private async postBlockers(e: EnquiryRow, now: Date): Promise<RawFieldError[]> {
    const attachments = await this.prisma.fileObject.count({
      where: { entityType: 'Enquiry', entityId: e.id, deletedAt: null },
    });
    return validatePostable(
      {
        type: e.type,
        lines: e.enquiryLines.map((l) => ({ loadingAt: l.loadingAt })),
        attachments,
        hasEmailSource: !!e.sourceEmailThreadId,
      },
      now,
    );
  }

  async post(id: string, dto: PostEnquiryDto, user: AuthUser, dryRun: boolean, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, e.status === 'SCHEDULED' ? 'scheduled_post' : 'post');
    const now = new Date();
    const blockers = await this.postBlockers(e, now);
    if (blockers.length)
      throw new AppException('VALIDATION_FAILED', undefined, { errors: blockers });

    const desc = this.descriptor(e);
    const preview = await this.distribution.preview(desc, user);
    const removed = new Set(dto.removeRecipientKeys ?? []);
    const drafts = preview.recipients.filter((r) => !removed.has(r.key));
    if (dto.addVendorIds?.length)
      drafts.push(...(await this.distribution.manualVendorDrafts(desc, dto.addVendorIds)));
    if (dryRun) return { dryRun: true, ...preview, recipients: drafts };

    const confirmed = new Set(dto.confirm ?? []);
    const warnings: string[] = [];
    const dupes = await this.findDuplicates(user, e.clientId, e.enquiryLines, e.id);
    const dupeCount = dupes.items.length + dupes.hidden;
    if (dupeCount) warnings.push('DUPLICATE');
    if (
      preview.vendorsAllowed &&
      preview.warnings.includes('NO_VENDOR_MATCH') &&
      !drafts.some((d) => d.kind === 'VENDOR')
    )
      warnings.push('NO_VENDOR_MATCH');
    const open = warnings.filter((w) => !confirmed.has(w));
    if (open.length) {
      throw new AppException('CONFIRMATION_REQUIRED', {
        warnings: open,
        duplicates: dupes.items.map((d) => d.number),
        duplicateItems: dupes.items.map((d) => ({
          id: d.id,
          number: d.number,
          status: d.status,
          owner: d.owner.name,
        })),
        duplicatesHidden: dupes.hidden,
      });
    }
    if (warnings.includes('DUPLICATE') && !dto.duplicateReason)
      throw fieldError('duplicateReason', 'REQUIRED');

    const next = await this.doPost(
      e,
      drafts,
      user.id,
      now,
      warnings.includes('DUPLICATE') ? dto.duplicateReason : undefined,
      warnings,
      false,
      warnings.includes('DUPLICATE') ? dupes.items.map((d) => d.number) : undefined,
    );
    if (warnings.includes('DUPLICATE'))
      await this.tellDuplicateOwners(e, dupes.items, dupes.ownerIds);
    return presentEnquiry(next);
  }

  /** Shared by manual post and the scheduled-post job. */
  private async doPost(
    e: EnquiryRow,
    drafts: RecipientDraft[],
    userId: string,
    now: Date,
    reason?: string,
    warnings: string[] = [],
    system = false,
    duplicateOf?: string[],
  ) {
    const kind = enquiryTimerKind(e.type, e.duration);
    const timer = await this.clock.timer(kind, e.priority, e.branchId);
    const quoteDeadlineAt =
      e.quoteDeadlineAt && e.quoteDeadlineAt > now
        ? e.quoteDeadlineAt
        : await this.clock.due(e.branchId, now, timer.quoteDeadlineMin, timer.respectWorkingHours);
    const action: EnquiryAction = e.status === 'SCHEDULED' ? 'scheduled_post' : 'post';
    const desc = this.descriptor(e);
    const result = await this.prisma.$transaction(async (tx) => {
      const row = await this.move(
        e,
        action,
        {
          patch: { postedAt: now, quoteDeadlineAt, scheduledFor: null },
          reason,
          system,
          data: {
            warnings,
            ...(duplicateOf ? { duplicateOf } : {}),
            quoteDeadlineAt,
            // one summary row lists who was sent to, instead of a row per recipient (ATOL-702, M14)
            recipientKeys: drafts.map((d) => d.key),
          },
        },
        tx,
      );
      const ids = await this.distribution.freeze(
        tx,
        { ...desc, version: row.version },
        drafts,
        userId,
      );
      return { row, ids };
    });
    await this.scheduleClocks(result.row);
    // M07: one acknowledgement task per recipient branch (executive + backup); never fails the posting
    await this.tasks.onRequirementPosted({
      kind: 'ENQUIRY',
      id: e.id,
      number: e.number,
      priority: e.priority,
      branchId: e.branchId,
      dueAt: result.row.quoteDeadlineAt ?? quoteDeadlineAt,
      timerKind: kind,
    });
    await this.distribution.notify({ ...desc, version: result.row.version }, result.ids, 'POST');
    await this.emit('requirement.status', result.row);
    return this.load(e.id);
  }

  async schedule(id: string, dto: ScheduleEnquiryDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    const postAt = new Date(dto.postAt);
    ENQUIRY_MACHINE.next(e.status, 'schedule');
    this.assertScheduleTime(postAt, e.enquiryLines, new Date());
    const blockers = await this.postBlockers(e, postAt);
    if (blockers.length)
      throw new AppException('VALIDATION_FAILED', undefined, { errors: blockers });
    const row = await this.move(e, 'schedule', {
      patch: { scheduledFor: postAt },
      data: { postAt },
    });
    await this.scheduleClocks(row);
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  async unschedule(id: string, user: AuthUser, version?: number, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'unschedule');
    await this.cancelClocks(e);
    const row = await this.move(e, 'unschedule', { patch: { scheduledFor: null } });
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  /** Job `scheduled-post`: posts at the scheduled time, or falls back to DRAFT and tells the creator (US-07.3). */
  async onScheduledPost(enquiryId: string, atIso: string): Promise<boolean> {
    const e = await this.prisma.enquiry.findFirst({
      where: { id: enquiryId, deletedAt: null },
      include: ENQUIRY_INCLUDE,
    });
    if (!e || e.status !== 'SCHEDULED' || e.scheduledFor?.toISOString() !== atIso) return false;
    const now = new Date();
    const blockers = await this.postBlockers(e, now);
    if (blockers.length) {
      const row = await this.move(e, 'unschedule', {
        patch: { scheduledFor: null },
        system: true,
        data: { failed: blockers.map((b) => b.code) },
      });
      await this.notifyOwner(e.ownerId, 'enquiry.schedule_failed', {
        id: e.id,
        number: e.number,
        errors: blockers,
      });
      await this.emit('requirement.status', row);
      return false;
    }
    const preview = await this.distribution.preview(this.descriptor(e));
    const owner = await this.prisma.user.findFirst({
      where: { employeeId: e.ownerId },
      select: { id: true },
    });
    await this.doPost(
      e,
      preview.recipients,
      owner?.id ?? e.createdBy ?? NIL,
      now,
      undefined,
      [],
      true,
    );
    return true;
  }

  private async notifyOwner(employeeId: string, event: string, payload: unknown): Promise<void> {
    const u = await this.prisma.user.findFirst({ where: { employeeId }, select: { id: true } });
    if (u) this.events.toUser(u.id, event, payload);
  }

  // ------------------------------------------------------------------ pause / resume / extend / cancel

  async pause(id: string, dto: PauseDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'pause');
    const reason = await requireReason(this.prisma, dto.reasonCodeId, ['PAUSE']);
    await this.cancelClocks(e);
    const row = await this.move(e, 'pause', {
      patch: { pausedAt: new Date(), reasonId: reason.id },
      reason: dto.remarks ?? reason.label,
      data: { reasonId: reason.id, reasonCode: reason.code },
    });
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  /** Resume returns to POSTED or QUOTING; paused working time is added back to every running clock (US-12.3). */
  async resume(id: string, user: AuthUser, version?: number, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'resume');
    const now = new Date();
    const pausedAt = e.pausedAt ?? now;
    const quotes = e.firstQuoteAt ? 1 : await this.prisma.quote.count({ where: { enquiryId: id } });
    const target: EnquiryStatus = quotes > 0 ? 'QUOTING' : 'POSTED';
    const timer = await this.clock.timer(
      enquiryTimerKind(e.type, e.duration),
      e.priority,
      e.branchId,
    );
    const rateLimit = await this.settings.get(
      `timers.rateNotUpdated.${rateLimitKind(e.type, e.duration)}`,
      {
        branchId: e.branchId,
      },
    );
    const qCal = await this.clock.calendar(e.branchId, timer.respectWorkingHours);
    const rCal = await this.clock.calendar(e.branchId, rateLimit.respectWorkingHours);
    const quoteDeadlineAt = e.quoteDeadlineAt
      ? shiftDueForPause(qCal, e.quoteDeadlineAt, pausedAt, now)
      : null;
    const rateDueAt = e.rateDueAt ? shiftDueForPause(rCal, e.rateDueAt, pausedAt, now) : null;
    const row = await this.move(e, 'resume', {
      wanted: target,
      patch: {
        pausedAt: null,
        reasonId: null,
        pausedTotalSec:
          e.pausedTotalSec + Math.max(0, Math.round((now.getTime() - pausedAt.getTime()) / 1000)),
        quoteDeadlineAt,
        rateDueAt,
      },
      data: { quoteDeadlineAt, rateDueAt, resumedTo: target },
    });
    await this.scheduleClocks(row);
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  async extend(id: string, dto: ExtendDeadlineDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    if (!['POSTED', 'QUOTING'].includes(e.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'extend',
      });
    }
    const current = e.quoteDeadlineAt ?? new Date();
    const next = new Date(dto.quoteDeadlineAt);
    if (next <= current) throw fieldError('quoteDeadlineAt', 'DEADLINE_IN_PAST');
    const limit = await this.settings.get('timers.enquiry.extensionLimitMin', {
      branchId: e.branchId,
    });
    const extraMin = (next.getTime() - current.getTime()) / 60_000;
    if (extraMin > limit && !isApprover(user)) {
      // beyond the limit a non-approver raises a request for a manager (doc 04 section 5, doc 03 section 6)
      const reason = dto.reason?.trim();
      if (!reason || reason.length < 5) throw fieldError('reason', 'REQUIRED');
      const req = await this.approvals.raise({
        type: 'DEADLINE_EXTENSION',
        entityType: 'Enquiry',
        entityId: e.id,
        branchId: e.branchId,
        user,
        reason,
        label: e.number,
        payload: {
          quoteDeadlineAt: next.toISOString(),
          previousDeadlineAt: current.toISOString(),
          extraMin: Math.round(extraMin),
          limitMin: limit,
        },
      });
      return {
        ...presentEnquiry(await this.load(id)),
        approvalPending: true as const,
        approvalId: req.id,
      };
    }
    return this.extendNow(e, next, dto.reason);
  }

  /** Applies an approved extension as the approver (no limit check; the request already passed the rank rule). */
  async extendApproved(
    id: string,
    nextIso: string,
    user: AuthUser,
    reason: string | undefined,
    approvalId: string,
  ) {
    const e = await this.loadWritable(user, id);
    if (!['POSTED', 'QUOTING'].includes(e.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'extend',
      });
    }
    const next = new Date(nextIso);
    if (next <= (e.quoteDeadlineAt ?? new Date()) || next <= new Date())
      throw fieldError('quoteDeadlineAt', 'DEADLINE_IN_PAST');
    await this.extendNow(e, next, reason, approvalId);
  }

  private async extendNow(e: EnquiryRow, next: Date, reason?: string, approvalId?: string) {
    // extending is not a status change: the machine is bypassed, the old deadline jobs go stale by payload
    await this.cancelClocks({ ...e, rateDueAt: null, scheduledFor: null });
    return this.extendTail(e, next, reason, approvalId);
  }

  private async extendTail(e: EnquiryRow, next: Date, reason?: string, approvalId?: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.enquiry.updateMany({
        where: { id: e.id, version: e.version },
        data: { quoteDeadlineAt: next, version: { increment: 1 } },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: e.version });
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id: e.id,
        branchId: e.branchId,
        from: e.status,
        to: e.status,
        action: 'extend_deadline',
        reason,
        data: { quoteDeadlineAt: next, previous: e.quoteDeadlineAt, approvalId },
      });
      return tx.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    });
    await this.scheduleClocks(updated);
    await this.distribution.notify(
      this.descriptor(await this.load(e.id)),
      await this.activeRecipientIds(e.id),
      'EXTEND',
    );
    await this.emit('requirement.updated', updated);
    return presentEnquiry(await this.load(e.id));
  }

  async cancel(id: string, dto: CancelEnquiryDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'cancel');
    const reason = await requireReason(this.prisma, dto.reasonCodeId, ['CANCEL']);
    const selected = await this.prisma.quote.count({
      where: { enquiryId: id, status: 'SELECTED' },
    });
    if (selected > 0 && !dto.confirm) {
      throw new AppException('CONFIRMATION_REQUIRED', { reason: 'SELECTED_QUOTE', selected });
    }
    await this.cancelClocks(e);
    const row = await this.move(e, 'cancel', {
      patch: { reasonId: reason.id, closedAt: new Date() },
      reason: dto.remarks ?? reason.label,
      data: { reasonId: reason.id, selectedQuotes: selected },
    });
    await this.distribution.notify(
      this.descriptor(await this.load(id)),
      await this.activeRecipientIds(id),
      'CANCEL',
    );
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  // ------------------------------------------------------------------ rate sent / close / reopen

  async markRateSent(id: string, dto: RateSentDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'mark_rate_sent');
    if (dto.channel) await this.options.assertCode('RATE_SENT_CHANNEL', dto.channel, 'channel');
    if (dto.clientRatePaise !== undefined) assertFieldGroup(user, 'client_rate', 'clientRatePaise');
    const quoted = e.firstQuoteAt ? 1 : await this.prisma.quote.count({ where: { enquiryId: id } });
    if (!quoted) throw fieldError('sentAt', 'NO_QUOTE_YET');
    const now = new Date();
    const sentAt = dto.sentAt ? new Date(dto.sentAt) : now;
    if (sentAt.getTime() > now.getTime() + 60_000)
      throw fieldError('sentAt', 'RATE_SENT_IN_FUTURE');
    if (e.firstQuoteAt && sentAt < e.firstQuoteAt)
      throw fieldError('sentAt', 'RATE_SENT_BEFORE_QUOTE');
    const late = e.status === 'RATE_NOT_UPDATED';
    await this.cancelClocks({ ...e, quoteDeadlineAt: null, scheduledFor: null });
    const row = await this.move(e, 'mark_rate_sent', {
      patch: {
        rateSentAt: sentAt,
        rateSentById: this.employeeOf(user),
        rateSentChannel: dto.channel ?? null,
        rateSentLate: late || e.rateSentLate,
        ...(dto.clientRatePaise !== undefined ? { clientRatePaise: dto.clientRatePaise } : {}),
      },
      reason: dto.note,
      data: {
        sentAt,
        channel: dto.channel ?? null,
        late,
        clientRatePaise: dto.clientRatePaise ?? null,
      },
    });
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  async close(id: string, dto: CloseEnquiryDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    const action: EnquiryAction =
      dto.outcome === 'WON'
        ? 'close_won'
        : dto.outcome === 'LOST'
          ? 'close_lost'
          : 'close_no_response';
    ENQUIRY_MACHINE.next(e.status, action);
    let reasonId = dto.reasonCodeId;
    if (!reasonId && e.status === 'RATE_NOT_UPDATED' && dto.outcome === 'LOST') {
      const def = await this.prisma.reasonCode.findUnique({
        where: { type_code: { type: 'LOST', code: 'RATE_NOT_UPDATED' } },
      });
      reasonId = def?.id;
    }
    const reason = await requireReason(
      this.prisma,
      reasonId,
      dto.outcome === 'WON' ? ['CLOSE'] : dto.outcome === 'LOST' ? ['LOST'] : ['LOST', 'CLOSE'],
    );
    await this.cancelClocks({ ...e, scheduledFor: null });
    const row = await this.move(e, action, {
      patch: { outcome: dto.outcome, reasonId: reason.id, closedAt: new Date() },
      reason: dto.remarks ?? reason.label,
      data: { outcome: dto.outcome, reasonId: reason.id, reasonCode: reason.code },
    });
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  /** Reopen needs a manager or the CMO and above (M03 US-13.4); returns to UNDER_EVALUATION. */
  async reopen(id: string, dto: ReopenDto, user: AuthUser, ifMatch?: number) {
    if (!isApprover(user)) throw new AppException('FORBIDDEN', { reason: 'REOPEN_NEEDS_APPROVER' });
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'reopen');
    const row = await this.move(e, 'reopen', {
      patch: { outcome: null, reasonId: null, closedAt: null },
      reason: dto.reason,
      data: { previousStatus: e.status, previousReasonId: e.reasonId },
    });
    await this.emit('requirement.status', row);
    return presentEnquiry(await this.load(id));
  }

  // ------------------------------------------------------------------ convert

  /** Creates one DRAFT placement per selected line (partial quantities allowed; the rest can be converted later). */
  async convert(id: string, dto: ConvertEnquiryDto, user: AuthUser, ifMatch?: number) {
    const e = await this.loadWritable(user, id);
    checkVersion(e.version, dto.version ?? ifMatch);
    ENQUIRY_MACHINE.next(e.status, 'convert');
    const converted = convertedByLine(e);
    const now = new Date();
    const errs: RawFieldError[] = [];
    const picked = dto.lines.map((l, i) => {
      const line = e.enquiryLines.find((x) => x.id === l.enquiryLineId);
      if (!line) {
        errs.push({ field: `lines.${i}.enquiryLineId`, code: 'NOT_ENQUIRY_LINE' });
        return null;
      }
      const remaining = remainingQty(line.qty, converted.get(line.id) ?? 0);
      if (l.qty > remaining)
        errs.push({
          field: `lines.${i}.qty`,
          code: 'QTY_EXCEEDS_REMAINING',
          params: { remaining },
        });
      converted.set(line.id, (converted.get(line.id) ?? 0) + l.qty);
      const loadingAt = l.loadingAt ? new Date(l.loadingAt) : line.loadingAt;
      if (!loadingAt || loadingAt <= now)
        errs.push({ field: `lines.${i}.loadingAt`, code: 'NEEDS_LOADING_TIME' });
      return { line, input: l, loadingAt: loadingAt as Date };
    });
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });

    // numbers are drawn before the transaction (D-83): the counter row is never locked across the conversion
    const numbers: string[] = [];
    for (const p of picked) if (p) numbers.push(await this.numbering.next('PLC'));
    const created = await this.prisma.$transaction(async (tx) => {
      const out: { id: string; number: string }[] = [];
      let n = 0;
      for (const p of picked) {
        if (!p) continue;
        const pl = await this.placements.createFromEnquiry(tx, {
          number: numbers[n++] as string,
          enquiry: {
            id: e.id,
            number: e.number,
            clientId: e.clientId,
            branchId: e.branchId,
            ownerId: e.ownerId,
            priority: e.priority,
            clientRatePaise: e.clientRatePaise,
          },
          line: {
            id: p.line.id,
            routeId: p.line.routeId,
            vehicleTypeId: p.line.vehicleTypeId,
            loadType: p.line.loadType,
            cargoClass: p.line.cargoClass,
            cargoLengthFt: p.line.cargoLengthFt,
            cargoWidthFt: p.line.cargoWidthFt,
            cargoHeightFt: p.line.cargoHeightFt,
            weightT: p.line.weightT,
          },
          qty: p.input.qty,
          loadingAt: p.loadingAt,
          loadingPoint: p.input.loadingPoint,
          unloadingPoint: p.input.unloadingPoint,
          quoteDeadlineAt: p.input.quoteDeadlineAt ? new Date(p.input.quoteDeadlineAt) : undefined,
          deadlineAt: p.input.deadlineAt ? new Date(p.input.deadlineAt) : undefined,
          userId: user.id,
        });
        out.push({ id: pl.id, number: pl.number });
      }
      const row = await this.move(
        e,
        'convert',
        { data: { placements: out.map((o) => o.number) } },
        tx,
      );
      return { out, row };
    });
    await this.emit('requirement.status', created.row);
    const placements = await Promise.all(
      created.out.map(async (p) =>
        presentPlacement(
          await this.prisma.placement.findUniqueOrThrow({
            where: { id: p.id },
            include: PLACEMENT_INCLUDE,
          }),
          user,
        ),
      ),
    );
    return { enquiry: presentEnquiry(await this.load(id)), placements };
  }

  // ------------------------------------------------------------------ recipients

  async recipients(id: string, user: AuthUser, exclude: string[] = []) {
    const e = await this.loadVisible(user, id);
    if (['DRAFT', 'SCHEDULED'].includes(e.status)) {
      const preview = await this.distribution.preview(this.descriptor(e), user);
      return {
        preview: true,
        ...preview,
        recipients: preview.recipients.filter((r) => !exclude.includes(r.key)),
      };
    }
    const rows = await this.prisma.requirementRecipient.findMany({
      take: LIST_CAP,
      where: { enquiryId: id, deliveryStatus: { not: 'SUPPRESSED' } },
      orderBy: [{ rank: 'asc' }, { createdAt: 'asc' }],
      include: {
        vendor: { select: { id: true, firm: true, type: true } },
        branch: { select: { id: true, name: true } },
        employee: { select: { id: true, name: true } },
      },
    });
    // branch-level users see their own branch rows only; vendor rows need the R-27 permission (US-15.3)
    const mine = user.scope.branchIds;
    const restricted =
      !user.scope.company &&
      !['COMPANY'].includes(user.scope.scope) &&
      e.ownerId !== user.employeeId;
    const visible = rows.filter((r) => {
      if (r.kind === 'VENDOR') return user.permissions.has('supply.view_eligible_vendors');
      if (restricted && r.kind === 'BRANCH') return !!r.branchId && mine.includes(r.branchId);
      return !restricted || r.kind === 'EMPLOYEE' ? true : false;
    });
    return { preview: false, data: plain(visible) };
  }

  async addRecipients(id: string, dto: AddRecipientsDto, user: AuthUser) {
    const e = await this.loadWritable(user, id);
    if (!OPEN_STATUSES.includes(e.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'add_recipients',
      });
    }
    const desc = this.descriptor(e);
    const drafts = await this.distribution.manualVendorDrafts(desc, dto.vendorIds);
    const ids = await this.prisma.$transaction(async (tx) => {
      const created = await this.distribution.freeze(tx, desc, drafts, user.id, true);
      await this.audit.transition(tx, {
        entity: 'Enquiry',
        id,
        branchId: e.branchId,
        from: e.status,
        to: e.status,
        action: 'add_recipients',
        data: { vendorIds: dto.vendorIds, count: created.length },
      });
      return created;
    });
    await this.distribution.notify(desc, ids, 'MANUAL_ADD');
    return this.recipients(id, user);
  }

  async removeRecipient(id: string, recipientId: string, user: AuthUser) {
    const e = await this.loadWritable(user, id);
    const row = await this.prisma.requirementRecipient.findFirst({
      where: { id: recipientId, enquiryId: id },
    });
    if (!row) throw new AppException('NOT_FOUND');
    await this.prisma.$transaction(async (tx) => {
      await tx.requirementRecipient.update({
        where: { id: recipientId },
        data: { deliveryStatus: 'SUPPRESSED' },
      });
      await this.audit.transition(tx, {
        entity: 'RequirementRecipient',
        id: recipientId,
        branchId: e.branchId,
        action: 'remove',
        data: { enquiryId: id, kind: row.kind, vendorId: row.vendorId, branchId: row.branchId },
      });
    });
    return { removed: true };
  }

  // ------------------------------------------------------------------ timer jobs (idempotent: re-read, check, act once)

  /** Job `quote-deadline`: QUOTING -> UNDER_EVALUATION at the deadline. A POSTED enquiry with no quote waits for the expiry sweep. */
  async onQuoteDeadline(id: string, dueAtIso: string): Promise<boolean> {
    const e = await this.prisma.enquiry.findUnique({ where: { id } });
    if (!e || e.deletedAt || e.quoteDeadlineAt?.toISOString() !== dueAtIso) return false;
    if (e.status !== 'QUOTING') return false;
    const row = await this.move(e, 'review', {
      system: true,
      data: { reason: 'deadline_reached' },
    });
    await this.notifyOwner(e.ownerId, 'enquiry.deadline_reached', { id, number: e.number });
    await this.emit('requirement.status', row);
    return true;
  }

  /** Job `enquiry-expire`: POSTED, no quote and nothing in progress after deadline + grace -> EXPIRED, owner alerted. */
  async onExpire(id: string, dueAtIso: string): Promise<boolean> {
    const e = await this.prisma.enquiry.findUnique({ where: { id } });
    if (!e || e.deletedAt || e.quoteDeadlineAt?.toISOString() !== dueAtIso) return false;
    if (e.status !== 'POSTED' || e.firstQuoteAt) return false;
    const openTasks = await this.prisma.task.count({ where: { enquiryId: id, status: 'OPEN' } });
    if (openTasks > 0) return false; // never EXPIRED while an unacknowledged task is open (escalate first)
    const row = await this.move(e, 'expire', { patch: { closedAt: new Date() }, system: true });
    await this.notifyOwner(e.ownerId, 'enquiry.expired', { id, number: e.number });
    await this.emit('requirement.status', row);
    return true;
  }

  /** Job `rate-not-updated` (US-12): flags once, alerts owner and branch manager. */
  async onRateNotUpdated(id: string, dueAtIso: string): Promise<boolean> {
    const e = await this.prisma.enquiry.findUnique({
      where: { id },
      include: { branch: { select: { managerEmployeeId: true } } },
    });
    if (!e || e.deletedAt || e.rateSentAt || e.rateDueAt?.toISOString() !== dueAtIso) return false;
    if (!ENQUIRY_MACHINE.can(e.status, 'rate_overdue')) return false;
    const row = await this.move(e, 'rate_overdue', {
      system: true,
      data: { rateDueAt: e.rateDueAt, flag: 'RATE_NOT_UPDATED' },
    });
    const payload = { id, number: e.number, rateDueAt: e.rateDueAt };
    await this.notifyOwner(e.ownerId, 'enquiry.rate_not_updated', payload);
    if (e.branch.managerEmployeeId)
      await this.notifyOwner(e.branch.managerEmployeeId, 'enquiry.rate_not_updated', payload);
    await this.emit('requirement.status', row);
    return true;
  }
}

export { dueAfter };
