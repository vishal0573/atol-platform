import { Injectable } from '@nestjs/common';
import { AllocationSource, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeMobile } from '../../common/validation/indian-formats';
import { SettingsService } from '../config/settings.service';
import { checkVersion, fieldError, requireReason } from '../requirements/guards';
import { plain } from '../requirements/plain';
import { RequirementAudit } from '../requirements/requirement-audit.service';
import { RequirementEvents } from '../requirements/requirement-events.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import { isValidRegNo, normalizeRegNo } from '../supply/domain/vehicle-reg';
import { reconcile } from './domain/placement.derive';
import { ACTIVE_PLACEMENT, ALLOCATION_MACHINE } from './domain/placement.machine';
import {
  AllocateDto,
  BackOutDto,
  ConfirmAllocationDto,
  UpdateAllocationDto,
} from './dto/placements.dto';
import { PlacementRow, canSeeVendorRate, presentPlacement } from './placement-view';
import { PlacementsService } from './placements.service';

const DAY = 86_400_000;

interface Details {
  vehicleRegNo?: string | null;
  vehicleId?: string | null;
  driverId?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
}

const vendorMatchesSource = (type: string, source: AllocationSource): boolean =>
  source === 'OWNER'
    ? type === 'OWNER' || type === 'BROKER_OWNER'
    : source === 'BROKER'
      ? type === 'BROKER' || type === 'BROKER_OWNER'
      : source === 'BROKER_OWNER'
        ? type === 'BROKER_OWNER'
        : false;

/**
 * Allocation lines (M04 US-03..06, US-12): one row per vehicle with source, vendor, vehicle, driver and the
 * (confidential) vendor rate. Quantities always reconcile: confirmed + selected + pending = required.
 */
@Injectable()
export class AllocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placements: PlacementsService,
    private readonly settings: SettingsService,
    private readonly blacklist: BlacklistLookupService,
    private readonly audit: RequirementAudit,
    private readonly events: RequirementEvents,
  ) {}

  // ------------------------------------------------------------------ shared checks

  private assertOpen(p: PlacementRow, action: string): void {
    if (!ACTIVE_PLACEMENT.includes(p.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Placement',
        from: p.status,
        action,
      });
    }
  }

  /** Normalises and checks vehicle/driver input; blacklisted vehicle, owner or driver are rejected (R-31). */
  private async resolveDetails(
    tx: Prisma.TransactionClient | PrismaService,
    input: Details & { vehicleRegNo?: string | null },
    errs: RawFieldError[],
  ): Promise<Details> {
    const out: Details = {
      vehicleRegNo: undefined,
      vehicleId: input.vehicleId ?? undefined,
      driverId: input.driverId ?? undefined,
      driverName: input.driverName ?? undefined,
      driverMobile: undefined,
    };
    if (input.vehicleRegNo) {
      const reg = normalizeRegNo(input.vehicleRegNo);
      if (!isValidRegNo(reg)) errs.push({ field: 'vehicleRegNo', code: 'INVALID_FORMAT' });
      else {
        out.vehicleRegNo = reg;
        const v = await tx.vehicle.findFirst({ where: { regNo: reg, deletedAt: null } });
        // a vehicle a partner added is not usable until ATOL staff verify it (D-93)
        if (v && !v.verifiedAt) errs.push({ field: 'vehicleRegNo', code: 'VEHICLE_NOT_VERIFIED' });
        else if (v) out.vehicleId = v.id;
      }
    }
    if (input.driverMobile) {
      const m = normalizeMobile(input.driverMobile);
      if (!m) errs.push({ field: 'driverMobile', code: 'INVALID_MOBILE' });
      else out.driverMobile = m;
    }
    if (out.driverId) {
      const d = await tx.driver.findFirst({ where: { id: out.driverId, deletedAt: null } });
      if (!d) errs.push({ field: 'driverId', code: 'REF_NOT_FOUND' });
      else {
        out.driverName ??= d.name;
        out.driverMobile ??= normalizeMobile(d.mobile) ?? d.mobile;
      }
    } else if (out.driverMobile) {
      const d = await tx.driver.findFirst({
        where: { mobile: { in: [out.driverMobile, out.driverMobile.slice(-10)] }, deletedAt: null },
      });
      if (d) out.driverId = d.id;
    }
    if (errs.length) return out;
    if (out.vehicleId) {
      const v = await tx.vehicle.findUnique({ where: { id: out.vehicleId } });
      if (await this.blacklist.isVehicleBlocked(out.vehicleId)) {
        throw new AppException('VEHICLE_BLACKLISTED', { vehicle: out.vehicleRegNo ?? v?.regNo });
      }
      if (
        v?.ownerVendorId &&
        (await this.blacklist.vendorsBlocked([v.ownerVendorId])).has(v.ownerVendorId)
      ) {
        throw new AppException('VEHICLE_BLACKLISTED', { vehicle: v.regNo, owner: true });
      }
    }
    if (
      out.driverId &&
      (await this.blacklist.blockedIds(['DRIVER'], [out.driverId])).has(out.driverId)
    ) {
      throw new AppException('DRIVER_BLACKLISTED', { driver: out.driverName });
    }
    return out;
  }

  /** Same vehicle already SELECTED/CONFIRMED on another open placement around the same time. */
  private async assertNoOverlap(
    tx: Prisma.TransactionClient | PrismaService,
    p: PlacementRow,
    regNo: string | undefined | null,
    selfLineId: string | undefined,
    overrideReason?: string,
  ): Promise<string | undefined> {
    if (!regNo) return undefined;
    const other = await tx.placementAllocation.findFirst({
      where: {
        vehicleRegNo: regNo,
        status: { in: ['SELECTED', 'CONFIRMED'] },
        ...(selfLineId ? { id: { not: selfLineId } } : {}),
        placement: {
          status: { in: [...ACTIVE_PLACEMENT] },
          loadingAt: {
            gt: new Date(p.loadingAt.getTime() - DAY),
            lt: new Date(p.loadingAt.getTime() + DAY),
          },
        },
      },
      include: { placement: { select: { number: true } } },
    });
    if (!other) return undefined;
    if (!overrideReason) {
      throw new AppException('CONFIRMATION_REQUIRED', {
        reason: 'VEHICLE_OVERLAP',
        placement: other.placement.number,
        vehicle: regNo,
      });
    }
    return overrideReason;
  }

  private async requireDetails(
    p: PlacementRow,
    d: { vehicleRegNo?: string | null; driverMobile?: string | null; driverName?: string | null },
  ): Promise<void> {
    const required = await this.settings.get('placement.requireVehicleDetails', {
      branchId: p.branchId,
    });
    if (!required) return;
    const errors: RawFieldError[] = [];
    if (!d.vehicleRegNo) errors.push({ field: 'vehicleRegNo', code: 'REQUIRED' });
    if (!d.driverMobile) errors.push({ field: 'driverMobile', code: 'REQUIRED' });
    if (errors.length) throw new AppException('MISSING_VEHICLE_DETAILS', undefined, { errors });
  }

  private async setVehicleOnTrip(
    tx: Prisma.TransactionClient,
    vehicleId: string,
    driverId: string | null | undefined,
    userId: string,
  ) {
    const now = new Date();
    await tx.vehicle.update({ where: { id: vehicleId }, data: { status: 'ON_TRIP' } });
    await tx.ownFleetStatusLog.updateMany({
      where: { vehicleId, toAt: null },
      data: { toAt: now },
    });
    await tx.ownFleetStatusLog.create({
      data: {
        vehicleId,
        status: 'ON_TRIP',
        fromAt: now,
        driverId: driverId ?? null,
        updatedBy: userId,
      },
    });
  }

  private async finish(placementId: string, user: AuthUser, extra: Record<string, unknown> = {}) {
    const row = await this.placements.load(placementId);
    return { ...presentPlacement(row, user), ...extra };
  }

  // ------------------------------------------------------------------ list

  async list(placementId: string, user: AuthUser) {
    const p = await this.placements.loadVisible(user, placementId);
    const full = presentPlacement(p, user);
    return { data: full.allocations, quantities: full.quantities };
  }

  // ------------------------------------------------------------------ allocate

  async allocate(placementId: string, dto: AllocateDto, user: AuthUser) {
    const p = await this.placements.loadVisible(user, placementId);
    this.assertOpen(p, 'allocate');
    const own = dto.source === 'OWN_FLEET';
    if (own && !user.permissions.has('placements.own_fleet')) throw new AppException('FORBIDDEN');
    const qty = own ? 1 : (dto.qty ?? 1);
    const rec = reconcile(p.qtyRequired, p.placementAllocations);
    if (rec.confirmed + rec.selected + qty > rec.required) {
      throw fieldError('qty', 'QTY_EXCEEDS_REQUIRED', { pending: rec.pending, requested: qty });
    }
    const errs: RawFieldError[] = [];
    let capped = false;
    let vendor: {
      id: string;
      type: string;
      firm: string;
      status: string;
      isActive: boolean;
    } | null = null;
    let quote: { id: string; ratePaise: bigint; qtyAvailable: number; revisionNo: number } | null =
      null;
    let allocQty = qty;

    if (own) {
      if (dto.vendorId) errs.push({ field: 'vendorId', code: 'UNKNOWN_FIELD' });
      if (!dto.vehicleId) errs.push({ field: 'vehicleId', code: 'REQUIRED' });
    } else {
      if (!dto.vendorId) errs.push({ field: 'vendorId', code: 'REQUIRED' });
      else {
        vendor = await this.prisma.vendor.findFirst({
          where: { id: dto.vendorId, deletedAt: null },
          select: { id: true, type: true, firm: true, status: true, isActive: true },
        });
        if (!vendor) errs.push({ field: 'vendorId', code: 'REF_NOT_FOUND' });
        else if (!vendorMatchesSource(vendor.type, dto.source))
          errs.push({
            field: 'source',
            code: 'SOURCE_MISMATCH',
            params: { vendorType: vendor.type },
          });
      }
      if (dto.vehicleId) errs.push({ field: 'vehicleId', code: 'UNKNOWN_FIELD' });
    }
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });

    if (vendor) {
      const blocked = await this.blacklist.vendorsBlocked([vendor.id]);
      if (blocked.has(vendor.id) || vendor.status === 'BLACKLISTED') {
        throw new AppException('VENDOR_BLACKLISTED', { vendor: vendor.firm });
      }
      if (vendor.status !== 'ACTIVE' || !vendor.isActive) {
        throw fieldError('vendorId', 'REF_INACTIVE', { vendor: vendor.firm });
      }
    }
    if (dto.quoteId) {
      const q = await this.prisma.quote.findFirst({
        where: { id: dto.quoteId, placementId, vendorId: dto.vendorId ?? undefined },
        select: { id: true, ratePaise: true, qtyAvailable: true, status: true, revisionNo: true },
      });
      if (!q || !['SUBMITTED', 'SELECTED'].includes(q.status))
        throw fieldError('quoteId', 'REF_NOT_FOUND');
      const taken = p.placementAllocations.filter(
        (a) => a.quoteId === q.id && ['SELECTED', 'CONFIRMED', 'COMPLETED'].includes(a.status),
      ).length;
      const room = Math.max(0, q.qtyAvailable - taken);
      if (room === 0) throw fieldError('quoteId', 'QUOTE_FULLY_USED', { offered: q.qtyAvailable });
      if (allocQty > room) {
        allocQty = room; // capped at the offered quantity (US-03.2)
        capped = true;
      }
      quote = q;
    }

    const details = await this.resolveDetails(
      this.prisma,
      {
        vehicleRegNo: dto.vehicleRegNo,
        driverId: dto.driverId,
        driverName: dto.driverName,
        driverMobile: dto.driverMobile,
      },
      errs,
    );
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    if (allocQty > 1 && (details.vehicleRegNo || details.driverId)) {
      throw fieldError('qty', 'ONE_VEHICLE_PER_LINE');
    }
    const overrideReason = await this.assertNoOverlap(
      this.prisma,
      p,
      details.vehicleRegNo,
      undefined,
      dto.overrideReason,
    );

    const ratePaise = dto.ratePaise ?? (quote ? Number(quote.ratePaise) : undefined);
    const reportingAt = dto.reportingAt ? new Date(dto.reportingAt) : p.loadingAt;
    const createdLines: { id: string; lineNo: number }[] = [];

    await this.prisma.$transaction(async (tx) => {
      let vehicleRegNo = details.vehicleRegNo;
      let vehicleId = details.vehicleId;
      let driverName = details.driverName;
      let driverMobile = details.driverMobile;
      const driverId = details.driverId;

      if (own) {
        const v = await tx.vehicle.findFirst({
          where: {
            id: dto.vehicleId,
            deletedAt: null,
            isActive: true,
            isOwnFleet: true,
            verifiedAt: { not: null },
          },
        });
        if (!v) throw fieldError('vehicleId', 'REF_NOT_FOUND');
        if (v.status !== 'AVAILABLE')
          throw fieldError('vehicleId', 'VEHICLE_NOT_AVAILABLE', { status: v.status });
        if (await this.blacklist.isVehicleBlocked(v.id))
          throw new AppException('VEHICLE_BLACKLISTED', { vehicle: v.regNo });
        vehicleId = v.id;
        vehicleRegNo = v.regNo;
        if (driverId) {
          const d = await tx.driver.findUnique({ where: { id: driverId } });
          driverName = d?.name ?? driverName;
          driverMobile = d ? (normalizeMobile(d.mobile) ?? d.mobile) : driverMobile;
        }
      }

      const max = await tx.placementAllocation.aggregate({
        where: { placementId },
        _max: { lineNo: true },
      });
      let lineNo = max._max.lineNo ?? 0;
      const pending = await tx.placementAllocation.findMany({
        where: { placementId, status: 'PENDING' },
        orderBy: { lineNo: 'asc' },
      });
      for (let i = 0; i < allocQty; i++) {
        const common = {
          source: dto.source as AllocationSource,
          vendorId: vendor?.id ?? null,
          quoteId: quote?.id ?? null,
          vehicleId: vehicleId ?? null,
          vehicleRegNo: vehicleRegNo ?? null,
          driverId: driverId ?? null,
          driverName: driverName ?? null,
          driverMobile: driverMobile ?? null,
          ratePaise: ratePaise ?? null,
          isInternalRate: own,
          reportingAt,
        };
        const reuse = pending[i];
        const line = reuse
          ? await tx.placementAllocation.update({
              where: { id: reuse.id },
              data: { ...common, status: ALLOCATION_MACHINE.next('PENDING', 'select') },
            })
          : await tx.placementAllocation.create({
              data: {
                placementId,
                lineNo: ++lineNo,
                ...common,
                status: ALLOCATION_MACHINE.next('PENDING', 'select'),
                createdBy: user.id,
              },
            });
        await this.audit.transition(tx, {
          entity: 'PlacementAllocation',
          id: line.id,
          branchId: p.branchId,
          from: 'PENDING',
          to: 'SELECTED',
          action: 'select',
          reason: overrideReason,
          data: {
            placementId,
            lineNo: line.lineNo,
            source: dto.source,
            vendorId: vendor?.id ?? null,
            quoteId: quote?.id ?? null,
            ratePaise: ratePaise ?? null,
          },
        });
        createdLines.push({ id: line.id, lineNo: line.lineNo });

        if (own) {
          // own fleet skips the quote: PENDING -> SELECTED -> CONFIRMED straight away (US-12)
          await this.requireDetails(p, { vehicleRegNo, driverMobile, driverName });
          await tx.placementAllocation.update({
            where: { id: line.id },
            data: {
              status: ALLOCATION_MACHINE.next('SELECTED', 'confirm'),
              confirmedAt: new Date(),
              confirmedById: user.employeeId ?? null,
            },
          });
          await this.audit.transition(tx, {
            entity: 'PlacementAllocation',
            id: line.id,
            branchId: p.branchId,
            from: 'SELECTED',
            to: 'CONFIRMED',
            action: 'confirm',
            data: { placementId, lineNo: line.lineNo, source: 'OWN_FLEET' },
          });
          await this.setVehicleOnTrip(tx, vehicleId as string, driverId, user.id);
        }
      }
      if (quote) {
        // selecting locks the quote (M06 US-10); once every vehicle is taken the other live quotes close
        await tx.quote.update({
          where: { id: quote.id },
          data: { status: 'SELECTED', lockedAt: new Date() },
        });
        await this.audit.transition(tx, {
          entity: 'Quote',
          id: quote.id,
          branchId: p.branchId,
          from: 'SUBMITTED',
          to: 'SELECTED',
          action: 'select',
          data: { placementId, lines: allocQty },
        });
        if (rec.confirmed + rec.selected + allocQty >= rec.required) {
          await tx.quote.updateMany({
            where: { placementId, status: 'SUBMITTED', id: { not: quote.id } },
            data: { status: 'NOT_SELECTED' },
          });
        }
      }
      await this.placements.syncFromLines(tx, placementId);
    });
    if (quote && vendor) {
      await this.events.quote('placement', placementId, 'quote.selected', {
        quoteId: quote.id,
        vendorId: vendor.id,
        revisionNo: quote.revisionNo,
        status: 'SELECTED',
      });
    }
    for (const l of createdLines)
      this.events.allocation(placementId, l.lineNo, own ? 'CONFIRMED' : 'SELECTED', vendor?.id);
    const next = await this.placements.load(placementId);
    await this.placements.emit('requirement.status', next);
    return this.finish(placementId, user, { capped, allocated: createdLines.length });
  }

  // ------------------------------------------------------------------ details / confirm

  private async line(placementId: string, lineNo: number) {
    const l = await this.prisma.placementAllocation.findUnique({
      where: { placementId_lineNo: { placementId, lineNo } },
    });
    if (!l) throw new AppException('NOT_FOUND');
    return l;
  }

  /** Staff edit of vehicle/driver/reporting time (and rate) on a SELECTED or CONFIRMED line. */
  async updateLine(placementId: string, lineNo: number, dto: UpdateAllocationDto, user: AuthUser) {
    const p = await this.placements.loadVisible(user, placementId);
    this.assertOpen(p, 'update_allocation');
    const l = await this.line(placementId, lineNo);
    if (!['SELECTED', 'CONFIRMED'].includes(l.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Allocation',
        from: l.status,
        action: 'update',
      });
    }
    const errs: RawFieldError[] = [];
    const d = await this.resolveDetails(this.prisma, dto, errs);
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    const override = await this.assertNoOverlap(
      this.prisma,
      p,
      d.vehicleRegNo,
      l.id,
      dto.overrideReason,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.placementAllocation.update({
        where: { id: l.id },
        data: {
          ...(d.vehicleRegNo
            ? { vehicleRegNo: d.vehicleRegNo, vehicleId: d.vehicleId ?? null }
            : {}),
          ...(d.driverName ? { driverName: d.driverName } : {}),
          ...(d.driverMobile ? { driverMobile: d.driverMobile } : {}),
          ...(d.driverId ? { driverId: d.driverId } : {}),
          ...(dto.ratePaise !== undefined && canSeeVendorRate(user)
            ? { ratePaise: dto.ratePaise }
            : {}),
          ...(dto.reportingAt ? { reportingAt: new Date(dto.reportingAt) } : {}),
        },
      });
      await this.audit.transition(tx, {
        entity: 'PlacementAllocation',
        id: l.id,
        branchId: p.branchId,
        from: l.status,
        to: l.status,
        action: 'details',
        reason: override,
        data: { placementId, lineNo, fields: Object.keys(dto) },
      });
    });
    this.events.allocation(placementId, lineNo, l.status, l.vendorId);
    return this.finish(placementId, user);
  }

  /** The vendor enters vehicle and driver on their own SELECTED line from the Partner app ("details received"). */
  async vendorDetails(
    vendorId: string,
    placementId: string,
    lineNo: number,
    dto: { vehicleRegNo: string; driverName: string; driverMobile: string },
  ) {
    const l = await this.prisma.placementAllocation.findUnique({
      where: { placementId_lineNo: { placementId, lineNo } },
      include: {
        placement: {
          select: { id: true, branchId: true, status: true, loadingAt: true, number: true },
        },
      },
    });
    if (!l || l.vendorId !== vendorId) throw new AppException('NOT_FOUND');
    if (l.status !== 'SELECTED' || !ACTIVE_PLACEMENT.includes(l.placement.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Allocation',
        from: l.status,
        action: 'details',
      });
    }
    const errs: RawFieldError[] = [];
    const d = await this.resolveDetails(this.prisma, dto, errs);
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    await this.prisma.$transaction(async (tx) => {
      await tx.placementAllocation.update({
        where: { id: l.id },
        data: {
          vehicleRegNo: d.vehicleRegNo,
          vehicleId: d.vehicleId ?? null,
          driverName: d.driverName,
          driverMobile: d.driverMobile,
          driverId: d.driverId ?? null,
        },
      });
      await this.audit.transition(tx, {
        entity: 'PlacementAllocation',
        id: l.id,
        branchId: l.placement.branchId,
        from: 'SELECTED',
        to: 'SELECTED',
        action: 'details_received',
        data: { placementId, lineNo, byVendor: vendorId },
      });
    });
    this.events.allocation(placementId, lineNo, 'SELECTED', vendorId);
    return { lineNo, status: 'SELECTED', detailsReceived: true };
  }

  /** The vendor declines a SELECTED line: it returns to PENDING without a vendor (doc 04 section 1.3). */
  async vendorDecline(vendorId: string, placementId: string, lineNo: number) {
    const l = await this.prisma.placementAllocation.findUnique({
      where: { placementId_lineNo: { placementId, lineNo } },
      include: { placement: { select: { branchId: true, status: true } } },
    });
    if (!l || l.vendorId !== vendorId) throw new AppException('NOT_FOUND');
    const to = ALLOCATION_MACHINE.next(l.status, 'decline');
    await this.prisma.$transaction(async (tx) => {
      await tx.placementAllocation.update({
        where: { id: l.id },
        data: {
          status: to,
          vendorId: null,
          quoteId: null,
          vehicleId: null,
          vehicleRegNo: null,
          driverId: null,
          driverName: null,
          driverMobile: null,
          ratePaise: null,
        },
      });
      if (l.quoteId)
        await tx.quote.update({ where: { id: l.quoteId }, data: { status: 'NOT_SELECTED' } });
      await this.audit.transition(tx, {
        entity: 'PlacementAllocation',
        id: l.id,
        branchId: l.placement.branchId,
        from: l.status,
        to,
        action: 'decline',
        data: { placementId, lineNo, byVendor: vendorId },
      });
      await this.placements.syncFromLines(tx, placementId);
    });
    this.events.allocation(placementId, lineNo, 'PENDING', vendorId);
    return { lineNo, status: 'PENDING' };
  }

  private async confirmLine(
    tx: Prisma.TransactionClient,
    p: PlacementRow,
    lineId: string,
    dto: ConfirmAllocationDto | undefined,
    user: AuthUser,
  ) {
    const l = await tx.placementAllocation.findUniqueOrThrow({ where: { id: lineId } });
    const to = ALLOCATION_MACHINE.next(l.status, 'confirm');
    const errs: RawFieldError[] = [];
    const d = await this.resolveDetails(
      tx,
      {
        vehicleRegNo: dto?.vehicleRegNo ?? l.vehicleRegNo,
        driverId: dto?.driverId ?? l.driverId,
        driverName: dto?.driverName ?? l.driverName,
        driverMobile: dto?.driverMobile ?? l.driverMobile,
        vehicleId: l.vehicleId,
      },
      errs,
    );
    if (errs.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: errs });
    // a vendor, vehicle, owner or driver blacklisted after selection must not be confirmed (M11 US-05)
    await this.blacklist.assertNotBlacklisted({
      vendorId: l.vendorId,
      vehicleId: d.vehicleId ?? l.vehicleId,
      driverId: d.driverId ?? l.driverId,
    });
    await this.requireDetails(p, d);
    const override = await this.assertNoOverlap(tx, p, d.vehicleRegNo, l.id, dto?.overrideReason);
    await tx.placementAllocation.update({
      where: { id: l.id },
      data: {
        status: to,
        vehicleRegNo: d.vehicleRegNo ?? l.vehicleRegNo,
        vehicleId: d.vehicleId ?? l.vehicleId,
        driverId: d.driverId ?? l.driverId,
        driverName: d.driverName ?? l.driverName,
        driverMobile: d.driverMobile ?? l.driverMobile,
        confirmedAt: new Date(),
        confirmedById: user.employeeId ?? null,
      },
    });
    await this.audit.transition(tx, {
      entity: 'PlacementAllocation',
      id: l.id,
      branchId: p.branchId,
      from: l.status,
      to,
      action: 'confirm',
      reason: override,
      data: { placementId: p.id, lineNo: l.lineNo, vehicleRegNo: d.vehicleRegNo ?? l.vehicleRegNo },
    });
    return l;
  }

  async confirm(placementId: string, lineNo: number, dto: ConfirmAllocationDto, user: AuthUser) {
    const p = await this.placements.loadVisible(user, placementId);
    this.assertOpen(p, 'confirm');
    const l = await this.line(placementId, lineNo);
    await this.prisma.$transaction(async (tx) => {
      await this.confirmLine(tx, p, l.id, dto, user);
      await this.placements.syncFromLines(tx, placementId);
    });
    this.events.allocation(placementId, lineNo, 'CONFIRMED', l.vendorId);
    await this.placements.emit('requirement.status', await this.placements.load(placementId));
    return this.finish(placementId, user);
  }

  /** Confirms every SELECTED line atomically; one missing detail aborts all (US-04 / doc 03 `POST /placements/{id}/confirm`). */
  async confirmAll(placementId: string, user: AuthUser, version?: number) {
    const p = await this.placements.loadWritable(user, placementId);
    checkVersion(p.version, version);
    this.assertOpen(p, 'confirm');
    const selected = p.placementAllocations.filter((a) => a.status === 'SELECTED');
    if (!selected.length) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Allocation',
        from: p.status,
        action: 'confirm',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      for (const l of selected) await this.confirmLine(tx, p, l.id, undefined, user);
      await this.placements.syncFromLines(tx, placementId);
    });
    for (const l of selected)
      this.events.allocation(placementId, l.lineNo, 'CONFIRMED', l.vendorId);
    await this.placements.emit('requirement.status', await this.placements.load(placementId));
    return this.finish(placementId, user, { confirmed: selected.length });
  }

  // ------------------------------------------------------------------ back-out

  async backOut(placementId: string, lineNo: number, dto: BackOutDto, user: AuthUser) {
    const p = await this.placements.loadVisible(user, placementId);
    this.assertOpen(p, 'back_out');
    const l = await this.line(placementId, lineNo);
    const reason = await requireReason(this.prisma, dto.reasonCodeId, ['BACKOUT']);
    const to = ALLOCATION_MACHINE.next(l.status, 'back_out');
    const afterReporting = new Date() > p.loadingAt;
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.placementAllocation.update({
        where: { id: l.id },
        data: { status: to, backedOutAt: new Date(), backOutReasonId: reason.id },
      });
      await this.audit.transition(tx, {
        entity: 'PlacementAllocation',
        id: l.id,
        branchId: p.branchId,
        from: l.status,
        to,
        action: 'back_out',
        reason: dto.remarks,
        data: {
          placementId,
          lineNo,
          reasonId: reason.id,
          vendorId: l.vendorId,
          severity: afterReporting ? 'CRITICAL' : 'NORMAL',
        },
      });
      // a new PENDING line replaces the vehicle; the vendor scorecard counts the back-out from this audit row
      const max = await tx.placementAllocation.aggregate({
        where: { placementId },
        _max: { lineNo: true },
      });
      const fresh = await tx.placementAllocation.create({
        data: {
          placementId,
          lineNo: (max._max.lineNo ?? 0) + 1,
          source: l.source,
          status: 'PENDING',
          createdBy: user.id,
        },
      });
      await this.audit.transition(tx, {
        entity: 'PlacementAllocation',
        id: fresh.id,
        branchId: p.branchId,
        to: 'PENDING',
        action: 'create',
        kind: 'CREATE',
        data: { placementId, lineNo: fresh.lineNo, replaces: lineNo },
      });
      if (l.source === 'OWN_FLEET' && l.vehicleId)
        await this.placements.releaseVehicle(tx, l.vehicleId, user.id);
      if (l.quoteId) {
        const others = await tx.placementAllocation.count({
          where: {
            quoteId: l.quoteId,
            id: { not: l.id },
            status: { in: ['SELECTED', 'CONFIRMED', 'COMPLETED'] },
          },
        });
        if (!others)
          await tx.quote.update({ where: { id: l.quoteId }, data: { status: 'NOT_SELECTED' } });
      }
      await this.placements.syncFromLines(tx, placementId, dto.remarks);
      // suggestion only: the next best quote that is not already selected is never auto-selected
      const suggestion = await tx.quote.findFirst({
        where: {
          placementId,
          status: 'SUBMITTED',
          ...(l.vendorId ? { vendorId: { not: l.vendorId } } : {}),
        },
        orderBy: { ratePaise: 'asc' },
        select: { id: true, vendorId: true, ratePaise: true, qtyAvailable: true },
      });
      return suggestion;
    });
    this.events.allocation(placementId, lineNo, 'BACKED_OUT', l.vendorId);
    await this.placements.emit('requirement.status', await this.placements.load(placementId));
    return this.finish(placementId, user, {
      afterReporting,
      suggestedQuote:
        result && canSeeVendorRate(user)
          ? plain(result)
          : result
            ? { id: result.id, vendorId: result.vendorId }
            : null,
    });
  }
}
