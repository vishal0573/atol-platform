import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { normalizeMobile } from '../../common/validation/indian-formats';
import { BlacklistLookupService } from './blacklist-lookup.service';
import { fleetStatusAt } from './domain/fleet-availability';
import { isValidRegNo, normalizeRegNo } from './domain/vehicle-reg';
import {
  CreateDriverDto,
  CreateVehicleDto,
  DriverListQueryDto,
  FleetBoardQueryDto,
  SetFleetStatusDto,
  UpdateDriverDto,
  UpdateVehicleDto,
  VehicleListQueryDto,
} from './dto/supply.dto';

registerScopeRule('Vehicle', {
  branch: ['homeBranchId', 'ownerVendor.onboardingBranchId'],
  vendor: 'ownerVendorId',
});
registerScopeRule('Driver', {
  branch: ['homeBranchId', 'vendor.onboardingBranchId'],
  vendor: 'vendorId',
});

const STALE_HOURS = 24;
const LICENCE_WARN_DAYS = 30;

const vehicleInclude = {
  vehicleType: { select: { id: true, category: true, name: true } },
  ownerVendor: { select: { id: true, firm: true, type: true } },
  homeBranch: { select: { id: true, code: true, name: true } },
  currentLocation: { select: { id: true, name: true } },
  // what a partner declared (US-M21-04): staff read it in the vehicle list and vendor detail
  availability: {
    select: { state: true, availableFrom: true, pin: true, placeName: true, updatedAt: true },
  },
} satisfies Prisma.VehicleInclude;

const asDate = (s: string | undefined) => (s ? new Date(s) : undefined);

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ScopeService,
    private readonly blacklist: BlacklistLookupService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  async list(q: VehicleListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.VehicleWhereInput[] = [{ deletedAt: null }];
    if (q.regNo) and.push({ regNo: { contains: normalizeRegNo(q.regNo) } });
    if (q.ownerVendorId) and.push({ ownerVendorId: q.ownerVendorId });
    if (q.isOwnFleet !== undefined) and.push({ isOwnFleet: q.isOwnFleet });
    if (q.status) and.push({ status: q.status });
    if (q.vehicleTypeId) and.push({ vehicleTypeId: q.vehicleTypeId });
    if (q.isActive !== undefined) and.push({ isActive: q.isActive });
    if (q.verified !== undefined) and.push({ verifiedAt: q.verified ? { not: null } : null });
    const where = await this.scope.scoped<Prisma.VehicleWhereInput>(user, 'Vehicle', { AND: and });
    const orderBy = parseSort(q.sort, ['regNo', 'createdAt', 'status'], [{ regNo: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vehicle.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: vehicleInclude,
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async visible(id: string, user: AuthUser) {
    return this.scope.requireVisible(
      user,
      'Vehicle',
      (where) =>
        this.prisma.vehicle.findFirst({
          where: where as Prisma.VehicleWhereInput,
          include: vehicleInclude,
        }),
      { id, deletedAt: null },
    );
  }

  async get(id: string, user: AuthUser) {
    const v = await this.visible(id, user);
    return { ...v, blacklisted: await this.blacklist.isVehicleBlocked(id) };
  }

  async assertVehicleType(id: string): Promise<void> {
    const t = await this.prisma.vehicleType.findUnique({
      where: { id },
      select: { isActive: true },
    });
    if (!t) throw this.invalid({ field: 'vehicleTypeId', code: 'REF_NOT_FOUND' });
    if (!t.isActive) throw this.invalid({ field: 'vehicleTypeId', code: 'REF_INACTIVE' });
  }

  async create(dto: CreateVehicleDto, user: AuthUser) {
    const regNo = normalizeRegNo(dto.regNo);
    if (!isValidRegNo(regNo)) throw this.invalid({ field: 'regNo', code: 'INVALID_REG_NO' });
    await this.assertVehicleType(dto.vehicleTypeId);
    const dup = await this.prisma.vehicle.findUnique({ where: { regNo }, select: { id: true } });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { id: dup.id, regNo },
        { errors: [{ field: 'regNo', code: 'UNIQUE' }] },
      );

    const own = !!dto.isOwnFleet;
    if (own) {
      if (!user.permissions.has('ownfleet.update')) throw new AppException('FORBIDDEN');
      if (!dto.homeBranchId)
        throw this.invalid({ field: 'homeBranchId', code: 'HOME_BRANCH_REQUIRED' });
      if (dto.ownerVendorId)
        throw this.invalid({ field: 'ownerVendorId', code: 'FIELD_NOT_ALLOWED' });
    } else {
      if (!dto.ownerVendorId)
        throw this.invalid({ field: 'ownerVendorId', code: 'OWNER_REQUIRED' });
      const owner = await this.scope.requireVisible(
        user,
        'Vendor',
        (where) =>
          this.prisma.vendor.findFirst({
            where: where as Prisma.VendorWhereInput,
            select: { id: true, type: true },
          }),
        { id: dto.ownerVendorId, deletedAt: null },
      );
      if (owner.type === 'BROKER')
        throw this.invalid({ field: 'ownerVendorId', code: 'INVALID_OWNER_TYPE' });
    }
    if (dto.arrangedByVendorId) {
      const b = await this.prisma.vendor.findFirst({
        where: { id: dto.arrangedByVendorId, deletedAt: null },
        select: { type: true },
      });
      if (!b) throw this.invalid({ field: 'arrangedByVendorId', code: 'REF_NOT_FOUND' });
      if (b.type === 'OWNER')
        throw this.invalid({ field: 'arrangedByVendorId', code: 'LINK_INVALID_TYPES' });
    }
    if (dto.homeBranchId) {
      const b = await this.prisma.branch.findUnique({ where: { id: dto.homeBranchId } });
      if (!b) throw this.invalid({ field: 'homeBranchId', code: 'REF_NOT_FOUND' });
      if (!user.scope.company) this.scope.assertBranch(user, dto.homeBranchId);
    }
    if (dto.currentLocationId)
      await this.assertLocation(dto.currentLocationId, 'currentLocationId');

    const row = await this.prisma.audited.vehicle.create({
      data: {
        regNo,
        vehicleTypeId: dto.vehicleTypeId,
        ownerVendorId: dto.ownerVendorId,
        arrangedByVendorId: dto.arrangedByVendorId,
        isOwnFleet: own,
        homeBranchId: dto.homeBranchId,
        currentLocationId: dto.currentLocationId,
        rcExpiry: asDate(dto.rcExpiry),
        createdBy: user.id,
      },
    });
    return this.get(row.id, user);
  }

  /** Staff confirm a partner-added vehicle. Already verified: nothing changes and nothing is audited. */
  async verify(id: string, user: AuthUser) {
    const v = await this.visible(id, user);
    if (!v.verifiedAt)
      await this.prisma.audited.vehicle.update({
        where: { id },
        data: { verifiedAt: new Date(), verifiedById: user.id },
      });
    return this.get(id, user);
  }

  private async assertLocation(id: string, field: string): Promise<void> {
    const l = await this.prisma.location.findUnique({ where: { id }, select: { isActive: true } });
    if (!l) throw this.invalid({ field, code: 'REF_NOT_FOUND' });
    if (!l.isActive) throw this.invalid({ field, code: 'REF_INACTIVE' });
  }

  async update(id: string, dto: UpdateVehicleDto, user: AuthUser) {
    const v = await this.visible(id, user);
    if (v.isOwnFleet && !user.permissions.has('ownfleet.update'))
      throw new AppException('FORBIDDEN');
    if (dto.vehicleTypeId) await this.assertVehicleType(dto.vehicleTypeId);
    if (dto.currentLocationId)
      await this.assertLocation(dto.currentLocationId, 'currentLocationId');
    if (dto.homeBranchId && !user.scope.company) this.scope.assertBranch(user, dto.homeBranchId);
    await this.prisma.audited.vehicle.update({
      where: { id },
      data: {
        vehicleTypeId: dto.vehicleTypeId,
        arrangedByVendorId: dto.arrangedByVendorId,
        homeBranchId: dto.homeBranchId,
        currentLocationId: dto.currentLocationId,
        rcExpiry: asDate(dto.rcExpiry),
        isActive: dto.isActive,
      },
    });
    return this.get(id, user);
  }
}

/** Names the UI shows next to ids: the vendor firm and the home branch. */
const DRIVER_INCLUDE = {
  vendor: { select: { id: true, firm: true } },
  homeBranch: { select: { id: true, name: true } },
} satisfies Prisma.DriverInclude;

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  /** M05-03 #3: a licence expiring within 30 days shows a warning badge. */
  private present<T extends { licenceExpiry: Date | null }>(d: T) {
    const soon =
      d.licenceExpiry !== null &&
      d.licenceExpiry.getTime() - Date.now() <= LICENCE_WARN_DAYS * 86_400_000;
    return { ...d, licenceExpiringSoon: soon };
  }

  async list(q: DriverListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.DriverWhereInput[] = [{ deletedAt: null }];
    if (q.q) {
      const mobile = normalizeMobile(q.q);
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { licenceNo: { contains: q.q.toUpperCase() } },
          ...(mobile ? [{ mobile }] : []),
        ],
      });
    }
    if (q.vendorId) and.push({ vendorId: q.vendorId });
    if (q.isOwnFleet !== undefined) and.push({ isOwnFleet: q.isOwnFleet });
    if (q.isActive !== undefined) and.push({ isActive: q.isActive });
    const where = await this.scope.scoped<Prisma.DriverWhereInput>(user, 'Driver', { AND: and });
    const orderBy = parseSort(q.sort, ['name', 'createdAt'], [{ name: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.driver.findMany({ where, orderBy, ...toSkipTake(q), include: DRIVER_INCLUDE }),
      this.prisma.driver.count({ where }),
    ]);
    return toPage(
      rows.map((r) => this.present(r)),
      total,
      q,
    );
  }

  async get(id: string, user: AuthUser) {
    const d = await this.scope.requireVisible(
      user,
      'Driver',
      (where) =>
        this.prisma.driver.findFirst({
          where: where as Prisma.DriverWhereInput,
          include: DRIVER_INCLUDE,
        }),
      { id, deletedAt: null },
    );
    return this.present(d);
  }

  async create(dto: CreateDriverDto, user: AuthUser) {
    const own = !!dto.isOwnFleet;
    if (own) {
      if (!user.permissions.has('ownfleet.update')) throw new AppException('FORBIDDEN');
      if (!dto.homeBranchId)
        throw this.invalid({ field: 'homeBranchId', code: 'HOME_BRANCH_REQUIRED' });
      if (dto.vendorId) throw this.invalid({ field: 'vendorId', code: 'FIELD_NOT_ALLOWED' });
    } else if (!dto.vendorId) {
      throw this.invalid({ field: 'vendorId', code: 'OWNER_REQUIRED' });
    }
    if (dto.vendorId)
      await this.scope.requireVisible(
        user,
        'Vendor',
        (where) =>
          this.prisma.vendor.findFirst({
            where: where as Prisma.VendorWhereInput,
            select: { id: true },
          }),
        { id: dto.vendorId, deletedAt: null },
      );
    if (dto.homeBranchId) {
      const b = await this.prisma.branch.findUnique({ where: { id: dto.homeBranchId } });
      if (!b) throw this.invalid({ field: 'homeBranchId', code: 'REF_NOT_FOUND' });
      if (!user.scope.company) this.scope.assertBranch(user, dto.homeBranchId);
    }
    const row = await this.prisma.audited.driver.create({
      data: {
        name: dto.name,
        mobile: normalizeMobile(dto.mobile) as string,
        licenceNo: dto.licenceNo,
        licenceExpiry: asDate(dto.licenceExpiry),
        vendorId: dto.vendorId,
        isOwnFleet: own,
        homeBranchId: dto.homeBranchId,
        createdBy: user.id,
      },
    });
    return this.get(row.id, user);
  }

  async update(id: string, dto: UpdateDriverDto, user: AuthUser) {
    const d = await this.get(id, user);
    if (d.isOwnFleet && !user.permissions.has('ownfleet.update'))
      throw new AppException('FORBIDDEN');
    if (dto.homeBranchId && !user.scope.company) this.scope.assertBranch(user, dto.homeBranchId);
    await this.prisma.audited.driver.update({
      where: { id },
      data: {
        name: dto.name,
        mobile: dto.mobile ? (normalizeMobile(dto.mobile) as string) : undefined,
        licenceNo: dto.licenceNo,
        licenceExpiry: asDate(dto.licenceExpiry),
        homeBranchId: dto.homeBranchId,
        isActive: dto.isActive,
      },
    });
    return this.get(id, user);
  }
}

/** Own-fleet board and availability windows (ATOL-303/306, M05-04). */
@Injectable()
export class OwnFleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ScopeService,
    private readonly blacklist: BlacklistLookupService,
    private readonly vehicles: VehiclesService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  async board(q: FleetBoardQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.VehicleWhereInput[] = [{ deletedAt: null, isOwnFleet: true, isActive: true }];
    if (q.homeBranchId) and.push({ homeBranchId: q.homeBranchId });
    if (q.vehicleTypeId) and.push({ vehicleTypeId: q.vehicleTypeId });
    const where = await this.scope.scoped<Prisma.VehicleWhereInput>(user, 'Vehicle', { AND: and });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vehicle.findMany({
        where,
        orderBy: { regNo: 'asc' },
        ...toSkipTake(q),
        include: {
          ...vehicleInclude,
          ownFleetStatusLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
        },
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    const now = new Date();
    const blocked = await this.blacklist.vehiclesBlocked(rows.map((r) => r.id));
    return toPage(
      rows.map(({ ownFleetStatusLogs: logs, ...v }) => {
        const last = logs[0];
        const stale = !last || now.getTime() - last.createdAt.getTime() > STALE_HOURS * 3_600_000;
        return {
          ...v,
          effectiveStatus: fleetStatusAt(v.status, logs, now, now),
          lastUpdatedAt: last?.createdAt ?? null,
          driverId: last?.driverId ?? null,
          stale,
          blacklisted: blocked.has(v.id),
          upcomingWindows: logs.filter((l) => l.toAt === null || l.toAt > now).slice(0, 5),
        };
      }),
      total,
      q,
    );
  }

  async history(vehicleId: string, user: AuthUser) {
    await this.ownVehicle(vehicleId, user);
    return {
      data: await this.prisma.ownFleetStatusLog.findMany({
        where: { vehicleId },
        orderBy: [{ fromAt: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      }),
    };
  }

  private async ownVehicle(id: string, user: AuthUser) {
    const v = await this.vehicles.visible(id, user);
    if (!v.isOwnFleet) throw this.invalid({ field: 'vehicleId', code: 'NOT_OWN_FLEET' });
    return v;
  }

  /**
   * Records an availability window. `fromAt` defaults to now; without `toAt` the status holds until the next change
   * (and closes earlier open windows). The change is audited and visible to matching immediately (reads the log).
   */
  async setStatus(vehicleId: string, dto: SetFleetStatusDto, user: AuthUser) {
    const v = await this.ownVehicle(vehicleId, user);
    this.scope.assertBranch(user, v.homeBranchId ?? '');
    const now = new Date();
    const fromAt = dto.fromAt ? new Date(dto.fromAt) : now;
    const toAt = dto.toAt ? new Date(dto.toAt) : null;
    if (toAt && toAt <= fromAt) throw this.invalid({ field: 'toAt', code: 'INVALID_DATE_RANGE' });
    if (dto.status === 'AVAILABLE' && (await this.blacklist.isVehicleBlocked(vehicleId)))
      throw new AppException('VEHICLE_BLACKLISTED');
    if (dto.locationId) {
      const l = await this.prisma.location.findUnique({ where: { id: dto.locationId } });
      if (!l) throw this.invalid({ field: 'locationId', code: 'REF_NOT_FOUND' });
    }
    if (dto.driverId) {
      const d = await this.prisma.driver.findFirst({
        where: { id: dto.driverId, deletedAt: null, isActive: true },
      });
      if (!d) throw this.invalid({ field: 'driverId', code: 'REF_NOT_FOUND' });
      if ((await this.blacklist.blockedIds(['DRIVER'], [dto.driverId])).size)
        throw new AppException('DRIVER_BLACKLISTED');
    }

    await this.prisma.$transaction(async (tx) => {
      if (toAt === null) {
        const open = await tx.ownFleetStatusLog.findMany({
          where: { vehicleId, toAt: null, fromAt: { lte: fromAt } },
        });
        for (const o of open) {
          await tx.ownFleetStatusLog.update({ where: { id: o.id }, data: { toAt: fromAt } });
          await this.audit.record(
            {
              action: 'UPDATE',
              entity: 'OwnFleetStatusLog',
              entityId: o.id,
              before: { toAt: null },
              after: { toAt: fromAt },
            },
            tx,
          );
        }
      }
      const log = await tx.ownFleetStatusLog.create({
        data: {
          vehicleId,
          status: dto.status,
          locationId: dto.locationId,
          driverId: dto.driverId,
          fromAt,
          toAt,
          updatedBy: user.id,
        },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'OwnFleetStatusLog',
          entityId: log.id,
          after: log,
          reason: dto.reason,
          branchId: v.homeBranchId,
        },
        tx,
      );
      // The vehicle row mirrors "now": only open-ended changes that have started, or windows covering now.
      const coversNow = fromAt <= now && (toAt === null || toAt > now);
      if (coversNow || (dto.locationId && fromAt <= now)) {
        const after = await tx.vehicle.update({
          where: { id: vehicleId },
          data: {
            ...(coversNow && toAt === null ? { status: dto.status } : {}),
            ...(dto.locationId ? { currentLocationId: dto.locationId } : {}),
          },
        });
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'Vehicle',
            entityId: vehicleId,
            before: { status: v.status, currentLocationId: v.currentLocationId },
            after: { status: after.status, currentLocationId: after.currentLocationId },
            reason: dto.reason,
            branchId: v.homeBranchId,
          },
          tx,
        );
      }
    });
    return this.history(vehicleId, user);
  }
}
