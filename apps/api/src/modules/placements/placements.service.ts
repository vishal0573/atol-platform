import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../../common/auth-user';
import { cargoDimensionsFor, validateCargo } from '../../common/cargo/cargo-rules';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { assertFieldGroup } from '../../common/field-mask';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService, registerScopeRule } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { LegacyTokensService } from '../legacy/legacy-tokens.service';
import {
  DistributionService,
  RecipientDraft,
  RequirementDescriptor,
} from '../requirements/distribution.service';
import { jobIds } from '../requirements/domain/timer-math';
import { checkVersion, fieldError, requireReason } from '../requirements/guards';
import { ApprovalWorkflow } from '../approvals/approval-workflow.service';
import { NumberingService } from '../requirements/numbering.service';
import { plain } from '../requirements/plain';
import { RequirementAccess, isApprover } from '../requirements/requirement-access.service';
import { RatesService } from '../rates/rates.service';
import { RequirementAudit } from '../requirements/requirement-audit.service';
import { RequirementClock } from '../requirements/requirement-clock.service';
import { RequirementEvents } from '../requirements/requirement-events.service';
import { TimersService } from '../requirements/timers.service';
import { TasksService } from '../tasks/tasks.service';
import { derivePlacementStatus, deriveSteps, reconcile } from './domain/placement.derive';
import { ACTIVE_PLACEMENT, LIVE_ALLOCATION, PLACEMENT_MACHINE } from './domain/placement.machine';
import {
  defaultPlacementDeadline,
  reportingBeforeQuoteDeadline,
  validatePlacementTimes,
} from './domain/placement.rules';
import {
  CancelPlacementDto,
  CompletePlacementDto,
  CreatePlacementDto,
  ExtendPlacementDto,
  FailPlacementDto,
  PlacementListQueryDto,
  PostPlacementDto,
  UpdatePlacementDto,
} from './dto/placements.dto';
import { PLACEMENT_INCLUDE, PlacementRow, presentPlacement } from './placement-view';
import { LIST_CAP } from '../../common/dto/query-caps';

registerScopeRule('Placement', { branch: 'branchId', owner: 'ownerId' });

const NIL = '00000000-0000-0000-0000-000000000000';
const DAY = 86_400_000;

type Priority = 'NORMAL' | 'URGENT' | 'CRITICAL';

interface CloseOutcome {
  to: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  reasonId?: string | null;
  lineStatus: (s: string) => 'COMPLETED' | 'CANCELLED' | null;
  remarks?: string;
  data?: Record<string, unknown>;
}

/** Placements (M04): lifecycle, deadlines, recipients, derived status. Allocation lines live in AllocationsService. */
@Injectable()
export class PlacementsService implements OnModuleInit {
  private readonly logger = new Logger(PlacementsService.name);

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
    private readonly cls: ClsService,
    private readonly tasks: TasksService,
    private readonly rates: RatesService,
    private readonly legacyTokens: LegacyTokensService,
    private readonly approvals: ApprovalWorkflow,
  ) {}

  onModuleInit(): void {
    this.timers.register('placement-deadline-missed', (p) =>
      this.cls.run(() =>
        this.onDeadlineMissed(String(p['placementId']), String(p['dueAt'])).then(() => undefined),
      ),
    );
  }

  // ------------------------------------------------------------------ helpers

  employeeOf(user: AuthUser): string {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    return user.employeeId;
  }

  async load(id: string): Promise<PlacementRow> {
    const p = await this.prisma.placement.findFirst({
      where: { id, deletedAt: null },
      include: PLACEMENT_INCLUDE,
    });
    if (!p) throw new AppException('NOT_FOUND');
    return p;
  }

  /** By id inside the user's scope (404 outside it). */
  loadVisible(user: AuthUser, id: string): Promise<PlacementRow> {
    return this.access.require(
      user,
      'Placement',
      (where) =>
        this.prisma.placement.findFirst({
          where,
          include: PLACEMENT_INCLUDE,
        }) as Promise<PlacementRow | null>,
      { id, deletedAt: null },
    );
  }

  /** For writes by the owning scope only (a recipient branch gets 403, not visible gets 404). */
  loadWritable(user: AuthUser, id: string): Promise<PlacementRow> {
    return this.access.requireWritable(
      user,
      'Placement',
      (where) =>
        this.prisma.placement.findFirst({
          where,
          include: PLACEMENT_INCLUDE,
        }) as Promise<PlacementRow | null>,
      { id, deletedAt: null },
    );
  }

  descriptor(p: {
    id: string;
    number: string;
    version: number;
    priority: Priority;
    branchId: string;
    routeId: string;
    vehicleTypeId: string;
    loadingAt: Date;
  }): RequirementDescriptor {
    return {
      kind: 'PLACEMENT',
      id: p.id,
      number: p.number,
      version: p.version,
      type: 'PLACEMENT',
      duration: 'IMMEDIATE',
      priority: p.priority,
      branchId: p.branchId,
      legs: [{ routeId: p.routeId, vehicleTypeId: p.vehicleTypeId, loadingAt: p.loadingAt }],
    };
  }

  emit(
    event: 'requirement.created' | 'requirement.updated' | 'requirement.status',
    p: { id: string; number: string; status: string; version: number; branchId: string },
  ) {
    return this.events.emit(event, {
      kind: 'placement',
      vendorVisible: true,
      id: p.id,
      number: p.number,
      status: p.status,
      version: p.version,
      branchId: p.branchId,
    });
  }

  private async attachFiles(tx: Prisma.TransactionClient, placementId: string, ids?: string[]) {
    if (!ids?.length) return;
    const found = await tx.fileObject.count({ where: { id: { in: ids }, deletedAt: null } });
    if (found !== new Set(ids).size) throw fieldError('attachmentFileIds', 'REF_NOT_FOUND');
    await tx.fileObject.updateMany({
      where: { id: { in: ids } },
      data: { entityType: 'Placement', entityId: placementId },
    });
  }

  private async activeRecipientIds(placementId: string): Promise<string[]> {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: { placementId, deliveryStatus: { not: 'SUPPRESSED' } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  // ------------------------------------------------------------------ create / edit

  async create(dto: CreatePlacementDto, user: AuthUser) {
    const ownerId = this.employeeOf(user);
    const emp = await this.prisma.employee.findUnique({
      where: { id: ownerId },
      select: { homeBranchId: true },
    });
    const branchId = dto.branchId ?? emp?.homeBranchId;
    if (!branchId) throw fieldError('branchId', 'REQUIRED');
    this.scope.assertBranch(user, branchId);
    if (dto.clientRatePaise !== undefined) assertFieldGroup(user, 'client_rate', 'clientRatePaise');

    const [client, route, vt] = await Promise.all([
      this.prisma.client.findFirst({ where: { id: dto.clientId, deletedAt: null } }),
      this.prisma.route.findUnique({ where: { id: dto.routeId } }),
      this.prisma.vehicleType.findUnique({ where: { id: dto.vehicleTypeId } }),
    ]);
    const errs: RawFieldError[] = [];
    if (!client) errs.push({ field: 'clientId', code: 'REF_NOT_FOUND' });
    else if (!client.isActive) errs.push({ field: 'clientId', code: 'REF_INACTIVE' });
    if (!route) errs.push({ field: 'routeId', code: 'REF_NOT_FOUND' });
    else if (!route.isActive) errs.push({ field: 'routeId', code: 'REF_INACTIVE' });
    if (!vt) errs.push({ field: 'vehicleTypeId', code: 'REF_NOT_FOUND' });
    else if (!vt.isActive) errs.push({ field: 'vehicleTypeId', code: 'REF_INACTIVE' });
    if (dto.enquiryId) {
      const where = await this.access.visible(user, 'Enquiry', { id: dto.enquiryId });
      const e = await this.prisma.enquiry.findFirst({ where });
      if (!e) errs.push({ field: 'enquiryId', code: 'REF_NOT_FOUND' });
      else if (['CANCELLED', 'EXPIRED'].includes(e.status))
        errs.push({ field: 'enquiryId', code: 'REF_INACTIVE' });
    }
    errs.push(...validateCargo({ ...dto, weightT: dto.cargoWeightT }, '', 'cargoWeightT'));
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });

    const loadingAt = new Date(dto.loadingAt);
    const deadlineAt = dto.deadlineAt
      ? new Date(dto.deadlineAt)
      : defaultPlacementDeadline(loadingAt);
    const times = validatePlacementTimes(
      {
        loadingAt,
        deadlineAt,
        quoteDeadlineAt: dto.quoteDeadlineAt ? new Date(dto.quoteDeadlineAt) : null,
      },
      new Date(),
      false,
    );
    if (times.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: times });

    const number = await this.numbering.next('PLC');
    const created = await this.prisma.$transaction(async (tx) => {
      const p = await tx.placement.create({
        data: {
          number,
          enquiryId: dto.enquiryId,
          clientId: dto.clientId,
          branchId,
          ownerId,
          routeId: dto.routeId,
          vehicleTypeId: dto.vehicleTypeId,
          qtyRequired: dto.qtyRequired,
          priority: dto.priority ?? 'NORMAL',
          loadingAt,
          loadingPoint: dto.loadingPoint,
          unloadingPoint: dto.unloadingPoint,
          loadType: dto.loadType ?? 'FTL',
          cargoClass: dto.cargoClass ?? 'STANDARD',
          ...cargoDimensionsFor(dto.cargoClass, dto),
          cargoWeightT: dto.cargoWeightT ?? null,
          quoteDeadlineAt: dto.quoteDeadlineAt ? new Date(dto.quoteDeadlineAt) : null,
          deadlineAt,
          clientRatePaise: dto.clientRatePaise,
          remarks: dto.remarks,
          internalRemarks: dto.internalRemarks,
          createdBy: user.id,
        },
      });
      await this.attachFiles(tx, p.id, dto.attachmentFileIds);
      await this.audit.transition(tx, {
        entity: 'Placement',
        id: p.id,
        branchId,
        to: 'DRAFT',
        action: 'create',
        data: { number, qtyRequired: dto.qtyRequired, enquiryId: dto.enquiryId ?? null },
        kind: 'CREATE',
      });
      return p;
    });
    await this.emit('requirement.created', created);
    if (dto.postNow) {
      return this.post(
        created.id,
        {
          removeRecipientKeys: dto.removeRecipientKeys,
          addVendorIds: dto.addVendorIds,
          confirm: dto.confirm,
        },
        user,
        false,
      );
    }
    return presentPlacement(await this.load(created.id), user);
  }

  /** Placement draft created by an enquiry conversion (same transaction as the enquiry status change). */
  async createFromEnquiry(
    tx: Prisma.TransactionClient,
    input: {
      /** Drawn by the caller before its transaction (NumberingService, D-83). */
      number: string;
      enquiry: {
        id: string;
        number: string;
        clientId: string;
        branchId: string;
        ownerId: string;
        priority: Priority;
        clientRatePaise: bigint | null;
      };
      line: {
        id: string;
        routeId: string;
        vehicleTypeId: string;
        loadType?: 'FTL' | 'PART_LOAD';
        cargoClass?: 'STANDARD' | 'ODC' | 'OVERWEIGHT';
        cargoLengthFt?: Prisma.Decimal | number | null;
        cargoWidthFt?: Prisma.Decimal | number | null;
        cargoHeightFt?: Prisma.Decimal | number | null;
        /** The enquiry line weight (tonnes); stored as the placement cargo weight. */
        weightT?: Prisma.Decimal | number | null;
      };
      qty: number;
      loadingAt: Date;
      loadingPoint?: string;
      unloadingPoint?: string;
      quoteDeadlineAt?: Date;
      deadlineAt?: Date;
      userId: string;
    },
  ) {
    const p = await tx.placement.create({
      data: {
        number: input.number,
        enquiryId: input.enquiry.id,
        enquiryLineId: input.line.id,
        clientId: input.enquiry.clientId,
        branchId: input.enquiry.branchId,
        ownerId: input.enquiry.ownerId,
        routeId: input.line.routeId,
        vehicleTypeId: input.line.vehicleTypeId,
        loadType: input.line.loadType ?? 'FTL',
        cargoClass: input.line.cargoClass ?? 'STANDARD',
        cargoLengthFt: input.line.cargoLengthFt ?? null,
        cargoWidthFt: input.line.cargoWidthFt ?? null,
        cargoHeightFt: input.line.cargoHeightFt ?? null,
        cargoWeightT: input.line.weightT ?? null,
        qtyRequired: input.qty,
        priority: input.enquiry.priority,
        loadingAt: input.loadingAt,
        loadingPoint: input.loadingPoint,
        unloadingPoint: input.unloadingPoint,
        quoteDeadlineAt: input.quoteDeadlineAt,
        deadlineAt: input.deadlineAt ?? defaultPlacementDeadline(input.loadingAt),
        clientRatePaise: input.enquiry.clientRatePaise,
        createdBy: input.userId,
      },
    });
    await this.audit.transition(tx, {
      entity: 'Placement',
      id: p.id,
      branchId: p.branchId,
      to: 'DRAFT',
      action: 'create',
      kind: 'CREATE',
      data: { number: input.number, fromEnquiry: input.enquiry.number, qtyRequired: input.qty },
    });
    return p;
  }

  async update(id: string, dto: UpdatePlacementDto, user: AuthUser, ifMatch?: number) {
    const p = await this.loadWritable(user, id);
    checkVersion(p.version, dto.version ?? ifMatch);
    if (
      p.status !== 'DRAFT' &&
      (!ACTIVE_PLACEMENT.includes(p.status) || p.status === 'FULLY_PLACED')
    ) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Placement',
        from: p.status,
        action: 'edit',
      });
    }
    const draft = p.status === 'DRAFT';
    if (!draft && (dto.routeId || dto.vehicleTypeId)) {
      throw fieldError(dto.routeId ? 'routeId' : 'vehicleTypeId', 'CANNOT_CHANGE_AFTER_POST');
    }
    if (dto.clientRatePaise !== undefined) assertFieldGroup(user, 'client_rate', 'clientRatePaise');
    const live = p.placementAllocations.filter((a) => LIVE_ALLOCATION.includes(a.status)).length;
    if (dto.qtyRequired !== undefined && dto.qtyRequired < live) {
      throw fieldError('qtyRequired', 'QTY_BELOW_ALLOCATED', { allocated: live });
    }
    const cargoTouched = [
      dto.loadType,
      dto.cargoClass,
      dto.cargoLengthFt,
      dto.cargoWidthFt,
      dto.cargoHeightFt,
      dto.cargoWeightT,
    ].some((v) => v !== undefined);
    const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
    const cargo = {
      cargoClass: dto.cargoClass ?? p.cargoClass,
      cargoLengthFt: dto.cargoLengthFt ?? dec(p.cargoLengthFt),
      cargoWidthFt: dto.cargoWidthFt ?? dec(p.cargoWidthFt),
      cargoHeightFt: dto.cargoHeightFt ?? dec(p.cargoHeightFt),
      cargoWeightT: dto.cargoWeightT !== undefined ? dto.cargoWeightT : dec(p.cargoWeightT),
    };
    if (cargoTouched) {
      const cargoErrs = validateCargo(
        { ...cargo, weightT: cargo.cargoWeightT },
        '',
        'cargoWeightT',
      );
      if (cargoErrs.length)
        throw new AppException('VALIDATION_FAILED', undefined, { errors: cargoErrs });
    }
    const loadingAt = dto.loadingAt ? new Date(dto.loadingAt) : p.loadingAt;
    const deadlineAt = dto.deadlineAt ? new Date(dto.deadlineAt) : p.deadlineAt;
    const quoteDeadlineAt = dto.quoteDeadlineAt ? new Date(dto.quoteDeadlineAt) : p.quoteDeadlineAt;
    const times = validatePlacementTimes(
      { loadingAt, deadlineAt, quoteDeadlineAt },
      new Date(),
      !draft,
    );
    if (times.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: times });

    const data: Prisma.PlacementUncheckedUpdateManyInput = {
      version: { increment: 1 },
      ...(dto.priority ? { priority: dto.priority } : {}),
      ...(dto.loadingAt ? { loadingAt } : {}),
      ...(dto.deadlineAt ? { deadlineAt } : {}),
      ...(dto.quoteDeadlineAt ? { quoteDeadlineAt } : {}),
      ...(dto.loadingPoint !== undefined ? { loadingPoint: dto.loadingPoint } : {}),
      ...(dto.unloadingPoint !== undefined ? { unloadingPoint: dto.unloadingPoint } : {}),
      ...(dto.clientRatePaise !== undefined ? { clientRatePaise: dto.clientRatePaise } : {}),
      ...(dto.remarks !== undefined ? { remarks: dto.remarks } : {}),
      ...(dto.internalRemarks !== undefined ? { internalRemarks: dto.internalRemarks } : {}),
      ...(dto.qtyRequired !== undefined ? { qtyRequired: dto.qtyRequired } : {}),
      ...(dto.loadType ? { loadType: dto.loadType } : {}),
      ...(cargoTouched
        ? {
            cargoClass: cargo.cargoClass,
            ...cargoDimensionsFor(cargo.cargoClass, cargo),
            cargoWeightT: cargo.cargoWeightT,
          }
        : {}),
      ...(draft && dto.routeId ? { routeId: dto.routeId } : {}),
      ...(draft && dto.vehicleTypeId ? { vehicleTypeId: dto.vehicleTypeId } : {}),
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.placement.updateMany({ where: { id, version: p.version }, data });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: p.version });
      const next = await tx.placement.findUniqueOrThrow({ where: { id } });
      await this.audit.transition(tx, {
        entity: 'Placement',
        id,
        branchId: p.branchId,
        from: p.status,
        to: p.status,
        action: 'edit',
        before: {
          loadingAt: p.loadingAt,
          deadlineAt: p.deadlineAt,
          quoteDeadlineAt: p.quoteDeadlineAt,
          qtyRequired: p.qtyRequired,
          clientRatePaise: p.clientRatePaise,
        },
        data: { changes: Object.keys(dto).filter((k) => k !== 'version'), version: next.version },
      });
      return next;
    });
    if (!draft) {
      if (dto.deadlineAt) {
        await this.timers.cancel(jobIds.placementDeadline(id, p.deadlineAt));
        await this.rescheduleDeadline(updated);
      }
      // customer rate / internal remarks never notify vendors
      const quiet = Object.keys(dto).every((k) =>
        ['version', 'clientRatePaise', 'internalRemarks'].includes(k),
      );
      if (!quiet) {
        await this.distribution.notify(
          this.descriptor(updated),
          await this.activeRecipientIds(id),
          'EDIT',
        );
      }
    }
    await this.emit('requirement.updated', updated);
    return presentPlacement(await this.load(id), user);
  }

  // ------------------------------------------------------------------ read

  async get(id: string, user: AuthUser) {
    return presentPlacement(await this.loadVisible(user, id), user);
  }

  async getByNumber(number: string, user: AuthUser) {
    const row = await this.access.require(
      user,
      'Placement',
      (where) =>
        this.prisma.placement.findFirst({
          where,
          include: PLACEMENT_INCLUDE,
        }) as Promise<PlacementRow | null>,
      { number, deletedAt: null },
    );
    return presentPlacement(row, user);
  }

  async list(q: PlacementListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.PlacementWhereInput[] = [{ deletedAt: null }];
    if (q.status) and.push({ status: { in: q.status.split(',') as never[] } });
    if (q.branchId) and.push({ branchId: q.branchId });
    if (q.ownerId) and.push({ ownerId: q.ownerId });
    if (q.mine) and.push({ ownerId: user.employeeId ?? NIL });
    if (q.clientId) and.push({ clientId: q.clientId });
    if (q.routeId) and.push({ routeId: q.routeId });
    if (q.overdue) and.push({ overdue: true });
    if (q.from) and.push({ loadingAt: { gte: new Date(q.from) } });
    if (q.to) and.push({ loadingAt: { lte: new Date(q.to) } });
    if (q.q) {
      and.push({
        OR: [
          { number: { contains: q.q, mode: 'insensitive' } },
          { client: { name: { contains: q.q, mode: 'insensitive' } } },
        ],
      });
    }
    const where = (await this.access.visible(user, 'Placement', {
      AND: and,
    })) as Prisma.PlacementWhereInput;
    const orderBy = parseSort(
      q.sort,
      ['createdAt', 'number', 'status', 'loadingAt', 'deadlineAt'],
      [{ createdAt: 'desc' }],
    ) as Prisma.PlacementOrderByWithRelationInput[];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.placement.findMany({
        where,
        orderBy,
        include: PLACEMENT_INCLUDE,
        ...toSkipTake(q),
      }),
      this.prisma.placement.count({ where }),
    ]);
    return toPage(
      rows.map((r) => presentPlacement(r as PlacementRow, user)),
      total,
      q,
    );
  }

  async timeline(id: string, user: AuthUser) {
    const p = await this.loadVisible(user, id);
    const rows = await this.prisma.auditLog.findMany({
      take: LIST_CAP,
      where: {
        OR: [
          { entity: 'Placement', entityId: p.id },
          {
            entity: 'PlacementAllocation',
            entityId: { in: p.placementAllocations.map((a) => a.id) },
          },
        ],
      },
      orderBy: { at: 'asc' },
      select: {
        id: true,
        entity: true,
        entityId: true,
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

  // ------------------------------------------------------------------ recipients

  async recipients(id: string, user: AuthUser, exclude: string[] = []) {
    const p = await this.loadVisible(user, id);
    if (p.status === 'DRAFT') {
      const preview = await this.distribution.preview(this.descriptor(p), user);
      return {
        preview: true,
        ...preview,
        recipients: preview.recipients.filter((r) => !exclude.includes(r.key)),
      };
    }
    return { preview: false, data: plain(await this.recipientRows(id, user)) };
  }

  private async recipientRows(placementId: string, user: AuthUser) {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: { placementId, deliveryStatus: { not: 'SUPPRESSED' } },
      orderBy: [{ rank: 'asc' }, { createdAt: 'asc' }],
      include: {
        vendor: {
          select: {
            id: true,
            firm: true,
            type: true,
            vendorContacts: { where: { isPrimary: true }, take: 1, select: { mobile: true } },
          },
        },
        branch: { select: { id: true, name: true } },
        employee: { select: { id: true, name: true } },
      },
    });
    // vendor firms are shown like the enquiry version: only to holders of supply.view_eligible_vendors (R-27)
    const numbers = user.permissions.has('supply.view_eligible_vendors');
    return rows
      .filter((r) => r.kind !== 'VENDOR' || numbers)
      .map(({ vendor, ...r }) => ({
        ...r,
        vendor: vendor
          ? {
              id: vendor.id,
              firm: vendor.firm,
              type: vendor.type,
              ...(numbers ? { mobile: vendor.vendorContacts[0]?.mobile ?? null } : {}),
            }
          : null,
      }));
  }

  async addRecipients(id: string, vendorIds: string[], user: AuthUser) {
    const p = await this.loadWritable(user, id);
    if (!ACTIVE_PLACEMENT.includes(p.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Placement',
        from: p.status,
        action: 'add_recipients',
      });
    }
    const desc = this.descriptor(p);
    const drafts = await this.distribution.manualVendorDrafts(desc, vendorIds);
    const created = await this.prisma.$transaction(async (tx) => {
      const ids = await this.distribution.freeze(tx, desc, drafts, user.id, true);
      await this.audit.transition(tx, {
        entity: 'Placement',
        id,
        branchId: p.branchId,
        action: 'add_recipients',
        from: p.status,
        to: p.status,
        data: { vendorIds, count: ids.length },
      });
      return ids;
    });
    await this.distribution.notify(desc, created, 'MANUAL_ADD');
    return { data: plain(await this.recipientRows(id, user)) };
  }

  async removeRecipient(id: string, recipientId: string, user: AuthUser) {
    const p = await this.loadWritable(user, id);
    const row = await this.prisma.requirementRecipient.findFirst({
      where: { id: recipientId, placementId: id },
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
        branchId: p.branchId,
        action: 'remove',
        data: { placementId: id, kind: row.kind, vendorId: row.vendorId, branchId: row.branchId },
      });
    });
    return { removed: true };
  }

  // ------------------------------------------------------------------ post

  async post(id: string, dto: PostPlacementDto, user: AuthUser, dryRun: boolean, ifMatch?: number) {
    const p = await this.loadWritable(user, id);
    checkVersion(p.version, dto.version ?? ifMatch);
    PLACEMENT_MACHINE.next(p.status, 'post');
    const now = new Date();

    const desc = this.descriptor(p);
    const preview = await this.distribution.preview(desc, user);
    const removed = new Set(dto.removeRecipientKeys ?? []);
    const drafts: RecipientDraft[] = preview.recipients.filter((r) => !removed.has(r.key));
    if (dto.addVendorIds?.length) {
      drafts.push(...(await this.distribution.manualVendorDrafts(desc, dto.addVendorIds)));
    }
    if (dryRun) return { dryRun: true, ...preview, recipients: drafts };

    // quote deadline defaults from settings (24x7 unless configured), clamped to the placement deadline
    const timer = await this.clock.timer('placement', p.priority, p.branchId);
    const quoteDeadlineAt =
      p.quoteDeadlineAt ??
      new Date(
        Math.min(
          (
            await this.clock.due(p.branchId, now, timer.quoteDeadlineMin, timer.respectWorkingHours)
          ).getTime(),
          p.deadlineAt.getTime(),
        ),
      );
    const errs = validatePlacementTimes(
      { loadingAt: p.loadingAt, quoteDeadlineAt, deadlineAt: p.deadlineAt },
      now,
      true,
    );
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });

    const confirmed = new Set(dto.confirm ?? []);
    const warnings: string[] = [];
    if (reportingBeforeQuoteDeadline(p.loadingAt, quoteDeadlineAt))
      warnings.push('REPORTING_BEFORE_QUOTE_DEADLINE');
    if (preview.warnings.includes('NO_VENDOR_MATCH') && !drafts.some((d) => d.kind === 'VENDOR'))
      warnings.push('NO_VENDOR_MATCH');
    const duplicates = await this.prisma.placement.findMany({
      where: {
        id: { not: id },
        clientId: p.clientId,
        routeId: p.routeId,
        vehicleTypeId: p.vehicleTypeId,
        status: { in: [...ACTIVE_PLACEMENT] },
        loadingAt: {
          gte: new Date(p.loadingAt.getTime() - DAY / 2),
          lte: new Date(p.loadingAt.getTime() + DAY / 2),
        },
      },
      select: { number: true },
    });
    if (duplicates.length) warnings.push('DUPLICATE');
    const open = warnings.filter((w) => !confirmed.has(w));
    if (open.length) {
      throw new AppException('CONFIRMATION_REQUIRED', {
        warnings: open,
        duplicates: duplicates.map((d) => d.number),
      });
    }
    if (warnings.includes('DUPLICATE') && !dto.duplicateReason)
      throw fieldError('duplicateReason', 'REQUIRED');

    const result = await this.prisma.$transaction(async (tx) => {
      const r = await tx.placement.updateMany({
        where: { id, version: p.version, status: 'DRAFT' },
        data: { status: 'POSTED', postedAt: now, quoteDeadlineAt, version: { increment: 1 } },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: p.version });
      const next = await tx.placement.findUniqueOrThrow({ where: { id } });
      const recipientIds = await this.distribution.freeze(
        tx,
        { ...desc, version: next.version },
        drafts,
        user.id,
      );
      await this.audit.transition(tx, {
        entity: 'Placement',
        id,
        branchId: p.branchId,
        from: 'DRAFT',
        to: 'POSTED',
        action: 'post',
        reason: warnings.includes('DUPLICATE') ? dto.duplicateReason : undefined,
        data: {
          recipients: recipientIds.length,
          // one summary row lists who was sent to, instead of a row per recipient (ATOL-702, M14)
          recipientKeys: drafts.map((d) => d.key),
          warnings,
          quoteDeadlineAt,
        },
      });
      return { next, recipientIds };
    });
    await this.rescheduleDeadline(p);
    // M07: one acknowledgement task per recipient branch (executive + backup); never fails the posting
    await this.tasks.onRequirementPosted({
      kind: 'PLACEMENT',
      id,
      number: p.number,
      priority: p.priority,
      branchId: p.branchId,
      dueAt: result.next.quoteDeadlineAt ?? p.deadlineAt,
      timerKind: 'placement',
      createdBy: user.employeeId,
    });
    await this.distribution.notify(
      { ...desc, version: result.next.version },
      result.recipientIds,
      'POST',
    );
    await this.emit('requirement.status', result.next);
    return presentPlacement(await this.load(id), user);
  }

  // ------------------------------------------------------------------ deadlines

  private rescheduleDeadline(p: { id: string; deadlineAt: Date }) {
    return this.timers.schedule(
      'placement-deadline-missed',
      { placementId: p.id, dueAt: p.deadlineAt.toISOString() },
      jobIds.placementDeadline(p.id, p.deadlineAt),
      p.deadlineAt,
    );
  }

  async extend(id: string, dto: ExtendPlacementDto, user: AuthUser, ifMatch?: number) {
    const p = await this.loadWritable(user, id);
    checkVersion(p.version, dto.version ?? ifMatch);
    if (!ACTIVE_PLACEMENT.includes(p.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Placement',
        from: p.status,
        action: 'extend',
      });
    }
    const now = new Date();
    const deadlineAt = dto.deadlineAt ? new Date(dto.deadlineAt) : p.deadlineAt;
    const quoteDeadlineAt = dto.quoteDeadlineAt ? new Date(dto.quoteDeadlineAt) : p.quoteDeadlineAt;
    if (dto.deadlineAt && deadlineAt <= now) throw fieldError('deadlineAt', 'DEADLINE_IN_PAST');
    const errs = validatePlacementTimes(
      { loadingAt: p.loadingAt, quoteDeadlineAt, deadlineAt },
      now,
      false,
    );
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    const limit = await this.settings.get('timers.placement.extensionLimitMin', {
      branchId: p.branchId,
    });
    const extraMin = (deadlineAt.getTime() - p.deadlineAt.getTime()) / 60_000;
    if (extraMin > limit && !isApprover(user)) {
      // beyond the limit a non-approver raises a request for a manager (doc 04 section 5, doc 03 section 6)
      const reason = dto.reason?.trim();
      if (!reason || reason.length < 5) throw fieldError('reason', 'REQUIRED');
      const req = await this.approvals.raise({
        type: 'DEADLINE_EXTENSION',
        entityType: 'Placement',
        entityId: p.id,
        branchId: p.branchId,
        user,
        reason,
        label: p.number,
        payload: {
          deadlineAt: deadlineAt.toISOString(),
          quoteDeadlineAt: quoteDeadlineAt?.toISOString() ?? null,
          previousDeadlineAt: p.deadlineAt.toISOString(),
          extraMin: Math.round(extraMin),
          limitMin: limit,
        },
      });
      return {
        ...presentPlacement(await this.load(id), user),
        approvalPending: true as const,
        approvalId: req.id,
      };
    }
    return this.extendNow(p, deadlineAt, quoteDeadlineAt, dto.reason, user);
  }

  /** Applies an approved extension as the approver (the request already passed the rank rule). */
  async extendApproved(
    id: string,
    payload: { deadlineAt?: string; quoteDeadlineAt?: string | null },
    user: AuthUser,
    reason: string | undefined,
    approvalId: string,
  ) {
    const p = await this.loadWritable(user, id);
    if (!ACTIVE_PLACEMENT.includes(p.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Placement',
        from: p.status,
        action: 'extend',
      });
    }
    const deadlineAt = payload.deadlineAt ? new Date(payload.deadlineAt) : p.deadlineAt;
    const quoteDeadlineAt = payload.quoteDeadlineAt
      ? new Date(payload.quoteDeadlineAt)
      : p.quoteDeadlineAt;
    if (deadlineAt <= new Date() || deadlineAt <= p.deadlineAt)
      throw fieldError('deadlineAt', 'DEADLINE_IN_PAST');
    await this.extendNow(p, deadlineAt, quoteDeadlineAt, reason, user, approvalId);
  }

  private async extendNow(
    p: PlacementRow,
    deadlineAt: Date,
    quoteDeadlineAt: Date | null,
    reason: string | undefined,
    user: AuthUser,
    approvalId?: string,
  ) {
    const id = p.id;
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.placement.updateMany({
        where: { id, version: p.version },
        data: { deadlineAt, quoteDeadlineAt, overdue: false, version: { increment: 1 } },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: p.version });
      await this.audit.transition(tx, {
        entity: 'Placement',
        id,
        branchId: p.branchId,
        from: p.status,
        to: p.status,
        action: 'extend_deadline',
        reason,
        data: { deadlineAt, quoteDeadlineAt, previousDeadlineAt: p.deadlineAt, approvalId },
      });
      return tx.placement.findUniqueOrThrow({ where: { id } });
    });
    await this.timers.cancel(jobIds.placementDeadline(id, p.deadlineAt));
    await this.rescheduleDeadline(updated);
    await this.distribution.notify(
      this.descriptor(updated),
      await this.activeRecipientIds(id),
      'EXTEND',
    );
    await this.emit('requirement.updated', updated);
    return presentPlacement(await this.load(id), user);
  }

  /** Timer `placement-deadline-missed`: red flag only, never closes (M04 US-07). Idempotent. */
  async onDeadlineMissed(placementId: string, dueAtIso: string): Promise<boolean> {
    const p = await this.prisma.placement.findUnique({ where: { id: placementId } });
    if (!p || p.deletedAt) return false;
    if (p.deadlineAt.toISOString() !== dueAtIso) return false; // deadline moved: a newer job exists
    if (!ACTIVE_PLACEMENT.includes(p.status) || p.overdue) return false;
    const lines = await this.prisma.placementAllocation.findMany({
      where: { placementId },
      select: { status: true },
    });
    const qty = reconcile(p.qtyRequired, lines);
    if (qty.confirmed >= qty.required) return false;
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.placement.updateMany({
        where: { id: placementId, overdue: false },
        data: { overdue: true },
      });
      if (!r.count) return null;
      await this.audit.transition(tx, {
        entity: 'Placement',
        id: placementId,
        branchId: p.branchId,
        from: p.status,
        to: p.status,
        action: 'overdue',
        system: true,
        data: { pending: qty.pending, escalation: 'CRITICAL' },
      });
      return tx.placement.findUniqueOrThrow({ where: { id: placementId } });
    });
    if (updated) await this.emit('requirement.updated', updated);
    return !!updated;
  }

  // ------------------------------------------------------------------ quantities and outcomes

  /** First quote hook for the quotes module (S4): POSTED -> QUOTES_RECEIVED. */
  async onFirstQuote(placementId: string): Promise<void> {
    const p = await this.prisma.placement.findUnique({ where: { id: placementId } });
    if (!p || !PLACEMENT_MACHINE.can(p.status, 'first_quote')) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.placement.update({
        where: { id: placementId },
        data: { status: 'QUOTES_RECEIVED', version: { increment: 1 } },
      });
      await this.audit.transition(tx, {
        entity: 'Placement',
        id: placementId,
        branchId: p.branchId,
        from: p.status,
        to: 'QUOTES_RECEIVED',
        action: 'first_quote',
        system: true,
      });
    });
  }

  /**
   * Recomputes quantities and status from the allocation lines inside `tx` (callers have just changed lines).
   * Writes one audit row per status step and keeps `qty_confirmed` in sync.
   */
  async syncFromLines(tx: Prisma.TransactionClient, placementId: string, reason?: string) {
    const p = await tx.placement.findUniqueOrThrow({ where: { id: placementId } });
    const lines = await tx.placementAllocation.findMany({
      where: { placementId },
      select: { status: true },
    });
    const quotes = await tx.quote.count({ where: { placementId } });
    const qty = reconcile(p.qtyRequired, lines);
    const target = derivePlacementStatus(
      p.status,
      qty,
      quotes > 0 || p.status === 'QUOTES_RECEIVED',
    );
    let current = p.status;
    for (const step of deriveSteps(p.status, target)) {
      PLACEMENT_MACHINE.next(current, 'derive', step);
      await this.audit.transition(tx, {
        entity: 'Placement',
        id: placementId,
        branchId: p.branchId,
        from: current,
        to: step,
        action: 'derive',
        reason,
        system: true,
        data: {
          confirmed: qty.confirmed,
          selected: qty.selected,
          pending: qty.pending,
          required: qty.required,
        },
      });
      current = step;
    }
    const next = await tx.placement.update({
      where: { id: placementId },
      data: { status: current, qtyConfirmed: qty.confirmed, version: { increment: 1 } },
    });
    return { placement: next, qty };
  }

  async releaseVehicle(tx: Prisma.TransactionClient, vehicleId: string, userId: string) {
    const now = new Date();
    await tx.vehicle.update({ where: { id: vehicleId }, data: { status: 'AVAILABLE' } });
    await tx.ownFleetStatusLog.updateMany({
      where: { vehicleId, toAt: null },
      data: { toAt: now },
    });
    await tx.ownFleetStatusLog.create({
      data: { vehicleId, status: 'AVAILABLE', fromAt: now, updatedBy: userId },
    });
  }

  private async closeWith(
    id: string,
    user: AuthUser,
    action: 'complete' | 'fail' | 'cancel',
    version: number | undefined,
    run: (p: PlacementRow, tx: Prisma.TransactionClient) => Promise<CloseOutcome>,
  ) {
    const p = await this.loadWritable(user, id);
    checkVersion(p.version, version);
    PLACEMENT_MACHINE.next(p.status, action);
    const now = new Date();
    const next = await this.prisma.$transaction(async (tx) => {
      const out = await run(p, tx);
      const to = PLACEMENT_MACHINE.next(p.status, action, out.to);
      for (const l of p.placementAllocations) {
        const ls = out.lineStatus(l.status);
        if (!ls) continue;
        await tx.placementAllocation.update({
          where: { id: l.id },
          data: { status: ls, ...(ls === 'COMPLETED' ? { completedAt: now } : {}) },
        });
        await this.audit.transition(tx, {
          entity: 'PlacementAllocation',
          id: l.id,
          branchId: p.branchId,
          from: l.status,
          to: ls,
          action: ls === 'COMPLETED' ? 'complete' : 'cancel',
          data: { placementId: id, lineNo: l.lineNo },
        });
        if (
          l.source === 'OWN_FLEET' &&
          l.vehicleId &&
          ['SELECTED', 'CONFIRMED', 'COMPLETED'].includes(l.status)
        ) {
          await this.releaseVehicle(tx, l.vehicleId, user.id);
        }
      }
      const kept = await tx.placementAllocation.count({
        where: { placementId: id, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      });
      const row = await tx.placement.update({
        where: { id },
        data: {
          status: to,
          reasonId: out.reasonId ?? null,
          closedAt: now,
          overdue: false,
          qtyConfirmed: kept,
          version: { increment: 1 },
        },
      });
      await this.audit.transition(tx, {
        entity: 'Placement',
        id,
        branchId: p.branchId,
        from: p.status,
        to,
        action,
        reason: out.remarks,
        data: { reasonId: out.reasonId ?? null, ...(out.data ?? {}) },
      });
      return row;
    });
    await this.timers.cancel(jobIds.placementDeadline(id, p.deadlineAt));
    await this.legacyTokensFor(id, action, user.id);
    if (action !== 'complete') {
      await this.distribution.notify(
        this.descriptor(next),
        await this.activeRecipientIds(id),
        'CANCEL',
      );
    }
    await this.emit('requirement.status', next);
    return presentPlacement(await this.load(id), user);
  }

  /**
   * Phase 3 legacy tokens (M15 US-M15-06): one per confirmed trip when the placement completes, revoked when it is cancelled.
   * Best effort: a failure here must not undo the placement; `POST /placements/:id/tokens` repairs a missing token.
   */
  private async legacyTokensFor(
    id: string,
    action: 'complete' | 'fail' | 'cancel',
    userId: string,
  ) {
    try {
      if (action === 'complete') await this.legacyTokens.issueForPlacement(id, userId);
      if (action === 'cancel')
        await this.legacyTokens.revokeForPlacement(id, 'PLACEMENT_CANCELLED', userId);
    } catch (e) {
      this.logger.error(`legacy token ${action} for placement ${id} failed: ${String(e)}`);
    }
  }

  /** Reported for loading: CONFIRMED lines become COMPLETED; partial completion needs a reason (doc 04 section 1.2). */
  complete(id: string, dto: CompletePlacementDto, user: AuthUser, ifMatch?: number) {
    return this.closeWith(id, user, 'complete', dto.version ?? ifMatch, async (p, tx) => {
      const qty = reconcile(p.qtyRequired, p.placementAllocations);
      if (qty.confirmed === 0) {
        throw new AppException('MISSING_VEHICLE_DETAILS', { reason: 'NO_CONFIRMED_LINES' });
      }
      const partial = qty.confirmed < qty.required;
      const reason = partial ? await requireReason(tx, dto.reasonCodeId, ['CLOSE', 'FAIL']) : null;
      // M09: completed placements feed rate_history (benchmarks), one row per CONFIRMED line
      await this.rates.recordCompletion(tx, p, p.placementAllocations);
      return {
        to: 'COMPLETED' as const,
        reasonId: reason?.id,
        remarks: dto.remarks,
        data: { partial, completed: qty.confirmed, pending: qty.required - qty.confirmed },
        lineStatus: (s: string) =>
          s === 'CONFIRMED'
            ? ('COMPLETED' as const)
            : s === 'SELECTED' || s === 'PENDING'
              ? ('CANCELLED' as const)
              : null,
      };
    });
  }

  fail(id: string, dto: FailPlacementDto, user: AuthUser, ifMatch?: number) {
    return this.closeWith(id, user, 'fail', dto.version ?? ifMatch, async (p, tx) => {
      const reason = await requireReason(tx, dto.reasonCodeId, ['FAIL']);
      return {
        to: 'FAILED' as const,
        reasonId: reason.id,
        remarks: dto.remarks,
        data: {
          escalate: 'BRANCH_MANAGER_CHAIN',
          confirmedKept: p.placementAllocations.filter((a) => a.status === 'CONFIRMED').length,
        },
        // confirmed vehicles stay; unconfirmed ones are released
        lineStatus: (s: string) =>
          s === 'SELECTED' || s === 'PENDING' ? ('CANCELLED' as const) : null,
      };
    });
  }

  cancel(id: string, dto: CancelPlacementDto, user: AuthUser, ifMatch?: number) {
    return this.closeWith(id, user, 'cancel', dto.version ?? ifMatch, async (p, tx) => {
      const reason = await requireReason(tx, dto.reasonCodeId, ['CANCEL', 'LOST']);
      const confirmedLines = p.placementAllocations.filter((a) =>
        ['CONFIRMED', 'COMPLETED'].includes(a.status),
      ).length;
      if (confirmedLines > 0 && !dto.confirm) {
        throw new AppException('CONFIRMATION_REQUIRED', {
          reason: 'CONFIRMED_VEHICLES',
          confirmed: confirmedLines,
        });
      }
      return {
        to: 'CANCELLED' as const,
        reasonId: reason.id,
        remarks: dto.remarks,
        data: { reasonType: reason.type, confirmedLines },
        lineStatus: (s: string) =>
          ['PENDING', 'SELECTED', 'CONFIRMED'].includes(s) ? ('CANCELLED' as const) : null,
      };
    });
  }
}
