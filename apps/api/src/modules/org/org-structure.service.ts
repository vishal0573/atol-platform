import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizePhone } from '../../common/validation/indian-formats';
import {
  BranchListQueryDto,
  CreateBranchDto,
  CreateHolidayDto,
  CreateRegionDto,
  CreateZoneDto,
  HolidayListQueryDto,
  ListQueryDto,
  PutCoverageDto,
  PutWorkingHoursDto,
  RegionListQueryDto,
  UpdateBranchDto,
  UpdateRegionDto,
  UpdateZoneDto,
} from './dto/org.dto';
import { isValidWindow } from './domain/working-hours';
import { assertBranchVisible, branchScope } from './org-scope';

const qWhere = (q: string | undefined) =>
  q
    ? {
        OR: [
          { code: { contains: q, mode: 'insensitive' as const } },
          { name: { contains: q, mode: 'insensitive' as const } },
        ],
      }
    : {};

@Injectable()
export class OrgStructureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ helpers
  /** The head/manager of a zone or region must be an ACTIVE Operations employee (US-M01-01, Assumed). */
  private async assertOperationsHead(id: string, field: string): Promise<void> {
    const e = await this.prisma.employee.findUnique({
      where: { id },
      select: { isActive: true, status: true, vertical: { select: { code: true } } },
    });
    if (!e) throw this.fieldError('REF_NOT_FOUND', field);
    if (!e.isActive || e.status === 'EXITED' || e.status === 'INACTIVE')
      throw this.fieldError('NOT_OPERATIONS', field);
    if (e.vertical.code !== 'OPERATIONS') throw this.fieldError('NOT_OPERATIONS', field);
  }

  private async assertActiveEmployee(id: string, field: string): Promise<void> {
    const e = await this.prisma.employee.findUnique({
      where: { id },
      select: { isActive: true, status: true },
    });
    if (!e) throw this.fieldError('REF_NOT_FOUND', field);
    if (!e.isActive || e.status === 'EXITED') throw this.fieldError('REF_INACTIVE', field);
  }

  private fieldError(code: string, field: string, params?: Record<string, unknown>): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors: [{ field, code, params }] });
  }

  private async mustFind<T>(p: Promise<T | null>): Promise<T> {
    const row = await p;
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  // ------------------------------------------------------------------ zones
  async listZones(q: ListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.ZoneWhereInput = {
      ...qWhere(q.q),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
    };
    const orderBy = parseSort(q.sort, ['code', 'name', 'createdAt'], [{ code: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.zone.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          headEmployee: { select: { id: true, name: true } },
          _count: { select: { regions: true, branches: true } },
        },
      }),
      this.prisma.zone.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  getZone(id: string) {
    return this.mustFind(
      this.prisma.zone.findUnique({
        where: { id },
        include: {
          headEmployee: { select: { id: true, name: true } },
          regions: { select: { id: true, code: true, name: true, isActive: true } },
        },
      }),
    );
  }

  async createZone(dto: CreateZoneDto, user: AuthUser) {
    if (dto.headEmployeeId) await this.assertOperationsHead(dto.headEmployeeId, 'headEmployeeId');
    return this.prisma.audited.zone.create({ data: { ...dto, createdBy: user.id } });
  }

  async updateZone(id: string, dto: UpdateZoneDto) {
    const zone = await this.mustFind(this.prisma.zone.findUnique({ where: { id } }));
    if (dto.headEmployeeId) await this.assertOperationsHead(dto.headEmployeeId, 'headEmployeeId');
    if (dto.isActive === false && zone.isActive) {
      const regions = await this.prisma.region.count({ where: { zoneId: id, isActive: true } });
      if (regions)
        throw new AppException('DEPENDENCIES_EXIST', { entity: 'regions', count: regions });
      const branches = await this.prisma.branch.count({ where: { zoneId: id, isActive: true } });
      if (branches)
        throw new AppException('DEPENDENCIES_EXIST', { entity: 'branches', count: branches });
    }
    return this.prisma.audited.zone.update({ where: { id }, data: dto });
  }

  // ------------------------------------------------------------------ regions
  async listRegions(q: RegionListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.RegionWhereInput = {
      ...qWhere(q.q),
      ...(q.zoneId ? { zoneId: q.zoneId } : {}),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
    };
    const orderBy = parseSort(q.sort, ['code', 'name', 'createdAt'], [{ code: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.region.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          zone: { select: { id: true, code: true, name: true } },
          managerEmployee: { select: { id: true, name: true } },
          _count: { select: { branches: true } },
        },
      }),
      this.prisma.region.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  getRegion(id: string) {
    return this.mustFind(
      this.prisma.region.findUnique({
        where: { id },
        include: {
          zone: { select: { id: true, code: true, name: true } },
          managerEmployee: { select: { id: true, name: true } },
          branches: { select: { id: true, code: true, name: true, isActive: true } },
        },
      }),
    );
  }

  async createRegion(dto: CreateRegionDto, user: AuthUser) {
    const zone = await this.prisma.zone.findUnique({ where: { id: dto.zoneId } });
    if (!zone) throw this.fieldError('REF_NOT_FOUND', 'zoneId');
    if (!zone.isActive) throw this.fieldError('REF_INACTIVE', 'zoneId');
    if (dto.managerEmployeeId)
      await this.assertOperationsHead(dto.managerEmployeeId, 'managerEmployeeId');
    return this.prisma.audited.region.create({ data: { ...dto, createdBy: user.id } });
  }

  async updateRegion(id: string, dto: UpdateRegionDto) {
    const region = await this.mustFind(this.prisma.region.findUnique({ where: { id } }));
    if (dto.managerEmployeeId)
      await this.assertOperationsHead(dto.managerEmployeeId, 'managerEmployeeId');
    if (dto.isActive === false && region.isActive) {
      const branches = await this.prisma.branch.count({ where: { regionId: id, isActive: true } });
      if (branches)
        throw new AppException('DEPENDENCIES_EXIST', { entity: 'branches', count: branches });
    }
    if (dto.zoneId && dto.zoneId !== region.zoneId) {
      const zone = await this.prisma.zone.findUnique({ where: { id: dto.zoneId } });
      if (!zone) throw this.fieldError('REF_NOT_FOUND', 'zoneId');
      if (!zone.isActive) throw this.fieldError('REF_INACTIVE', 'zoneId');
      return this.moveRegion(region, dto, dto.zoneId);
    }
    return this.prisma.audited.region.update({ where: { id }, data: dto });
  }

  /** Region -> another zone: every branch of the region rolls up to the new zone in one transaction (US-M01-01). */
  private async moveRegion(
    before: Prisma.RegionGetPayload<object>,
    dto: UpdateRegionDto,
    zoneId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.region.update({ where: { id: before.id }, data: dto });
      await this.audit.record(
        { action: 'UPDATE', entity: 'Region', entityId: before.id, before, after },
        tx,
      );
      const branches = await tx.branch.findMany({
        where: { regionId: before.id },
        select: { id: true, zoneId: true },
      });
      await tx.branch.updateMany({ where: { regionId: before.id }, data: { zoneId } });
      for (const b of branches) {
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'Branch',
            entityId: b.id,
            before: { zoneId: b.zoneId },
            after: { zoneId },
            reason: 'Region moved to another zone',
          },
          tx,
        );
      }
      return after;
    });
  }

  // ------------------------------------------------------------------ branches
  async listBranches(q: BranchListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const where: Prisma.BranchWhereInput = {
      AND: [
        branchScope(user),
        qWhere(q.q),
        q.zoneId ? { zoneId: q.zoneId } : {},
        q.regionId ? { regionId: q.regionId } : {},
        q.isActive === undefined ? {} : { isActive: q.isActive },
      ],
    };
    const orderBy = parseSort(q.sort, ['code', 'name', 'createdAt'], [{ code: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          zone: { select: { id: true, code: true, name: true } },
          region: { select: { id: true, code: true, name: true } },
          managerEmployee: { select: { id: true, name: true } },
          location: { select: { id: true, name: true, state: true } },
        },
      }),
      this.prisma.branch.count({ where }),
    ]);
    return toPage(
      rows.map((b) => ({ ...b, warnings: b.managerEmployeeId ? [] : ['NO_BRANCH_MANAGER'] })),
      total,
      q,
    );
  }

  async getBranch(id: string, user: AuthUser) {
    assertBranchVisible(user, id);
    const b = await this.mustFind(
      this.prisma.branch.findUnique({
        where: { id },
        include: {
          zone: { select: { id: true, code: true, name: true } },
          region: { select: { id: true, code: true, name: true } },
          managerEmployee: { select: { id: true, name: true, mobile: true } },
          location: { select: { id: true, name: true, state: true } },
          branchWorkingHours: { orderBy: { weekday: 'asc' } },
          branchCoverages: {
            include: { location: { select: { id: true, name: true, state: true } } },
          },
        },
      }),
    );
    return { ...b, warnings: b.managerEmployeeId ? [] : ['NO_BRANCH_MANAGER'] };
  }

  private normalizePhones(phones: string[]): string[] {
    return [...new Set(phones.map((p) => normalizePhone(p) as string))];
  }

  async createBranch(dto: CreateBranchDto, user: AuthUser) {
    const region = await this.prisma.region.findUnique({ where: { id: dto.regionId } });
    if (!region) throw this.fieldError('REF_NOT_FOUND', 'regionId');
    if (!region.isActive) throw this.fieldError('REF_INACTIVE', 'regionId');
    if (dto.zoneId && dto.zoneId !== region.zoneId)
      throw this.fieldError('INVALID_FORMAT', 'zoneId');
    if (dto.locationId) await this.assertLocation(dto.locationId, 'locationId');
    if (dto.managerEmployeeId)
      await this.assertActiveEmployee(dto.managerEmployeeId, 'managerEmployeeId');
    const { zoneId: _zone, ...rest } = dto;
    const created = await this.prisma.audited.branch.create({
      data: {
        ...rest,
        phones: this.normalizePhones(dto.phones),
        zoneId: region.zoneId,
        createdBy: user.id,
      },
    });
    return { ...created, warnings: created.managerEmployeeId ? [] : ['NO_BRANCH_MANAGER'] };
  }

  private async assertLocation(id: string, field: string): Promise<void> {
    const loc = await this.prisma.location.findUnique({
      where: { id },
      select: { isActive: true },
    });
    if (!loc) throw this.fieldError('REF_NOT_FOUND', field);
    if (!loc.isActive) throw this.fieldError('REF_INACTIVE', field);
  }

  /** Active people tied to the branch: home branch or an extra mapping. */
  async countBranchEmployees(branchId: string): Promise<number> {
    return this.prisma.employee.count({
      where: {
        isActive: true,
        status: { notIn: ['EXITED', 'INACTIVE'] },
        OR: [{ homeBranchId: branchId }, { employeeBranches: { some: { branchId } } }],
      },
    });
  }

  async updateBranch(id: string, dto: UpdateBranchDto, user: AuthUser) {
    assertBranchVisible(user, id);
    const branch = await this.mustFind(this.prisma.branch.findUnique({ where: { id } }));
    if (dto.managerEmployeeId)
      await this.assertActiveEmployee(dto.managerEmployeeId, 'managerEmployeeId');
    if (dto.locationId) await this.assertLocation(dto.locationId, 'locationId');
    const data: Prisma.BranchUncheckedUpdateInput = {
      name: dto.name,
      address: dto.address,
      locationId: dto.locationId,
      managerEmployeeId: dto.managerEmployeeId,
      isActive: dto.isActive,
      ...(dto.phones ? { phones: this.normalizePhones(dto.phones) } : {}),
    };
    if (dto.regionId && dto.regionId !== branch.regionId) {
      const region = await this.prisma.region.findUnique({ where: { id: dto.regionId } });
      if (!region) throw this.fieldError('REF_NOT_FOUND', 'regionId');
      if (!region.isActive) throw this.fieldError('REF_INACTIVE', 'regionId');
      data.regionId = region.id;
      data.zoneId = region.zoneId;
    }
    if (dto.isActive === false && branch.isActive) {
      const count = await this.countBranchEmployees(id);
      if (count) throw new AppException('BRANCH_HAS_EMPLOYEES', { count });
    }
    const updated = await this.prisma.audited.branch.update({ where: { id }, data });
    return { ...updated, warnings: updated.managerEmployeeId ? [] : ['NO_BRANCH_MANAGER'] };
  }

  // ------------------------------------------------------------------ working hours
  async putWorkingHours(branchId: string, dto: PutWorkingHoursDto, user: AuthUser) {
    assertBranchVisible(user, branchId);
    await this.mustFind(
      this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
    );
    const weekdays = new Set(dto.days.map((d) => d.weekday));
    const errors = [] as { field: string; code: string }[];
    if (weekdays.size !== 7) errors.push({ field: 'days', code: 'INVALID_FORMAT' });
    dto.days.forEach((d, i) => {
      if (d.isOff) return;
      if (!d.opensAt || !d.closesAt || !isValidWindow(d.opensAt, d.closesAt))
        errors.push({ field: `days[${i}].closesAt`, code: 'INVALID_TIME' });
    });
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });

    return this.prisma.$transaction(async (tx) => {
      const before = await tx.branchWorkingHour.findMany({
        where: { branchId },
        orderBy: { weekday: 'asc' },
      });
      for (const d of dto.days) {
        const data = {
          isOff: d.isOff,
          opensAt: d.isOff ? '00:00' : (d.opensAt as string),
          closesAt: d.isOff ? '00:00' : (d.closesAt as string),
        };
        await tx.branchWorkingHour.upsert({
          where: { branchId_weekday: { branchId, weekday: d.weekday } },
          create: { branchId, weekday: d.weekday, createdBy: user.id, ...data },
          update: data,
        });
      }
      const after = await tx.branchWorkingHour.findMany({
        where: { branchId },
        orderBy: { weekday: 'asc' },
      });
      await this.audit.record(
        {
          action: before.length ? 'UPDATE' : 'CREATE',
          entity: 'BranchWorkingHour',
          entityId: branchId,
          branchId,
          before,
          after,
        },
        tx,
      );
      return after;
    });
  }

  async getWorkingHours(branchId: string, user: AuthUser) {
    assertBranchVisible(user, branchId);
    return this.prisma.branchWorkingHour.findMany({
      where: { branchId },
      orderBy: { weekday: 'asc' },
    });
  }

  // ------------------------------------------------------------------ coverage
  async getCoverage(branchId: string, user: AuthUser) {
    assertBranchVisible(user, branchId);
    await this.mustFind(
      this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
    );
    return this.prisma.branchCoverage.findMany({
      where: { branchId },
      include: { location: { select: { id: true, name: true, state: true, pin: true } } },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async putCoverage(branchId: string, dto: PutCoverageDto, user: AuthUser) {
    assertBranchVisible(user, branchId);
    await this.mustFind(
      this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
    );
    const unique = new Map(dto.items.map((i) => [`${i.locationId}:${i.role}`, i]));
    const ids = [...new Set(dto.items.map((i) => i.locationId))];
    const found = await this.prisma.location.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true },
    });
    const ok = new Set(found.map((f) => f.id));
    const bad = dto.items
      .map((i, idx) => ({ i, idx }))
      .filter(({ i }) => !ok.has(i.locationId))
      .map(({ idx }) => ({ field: `items[${idx}].locationId`, code: 'REF_NOT_FOUND' }));
    if (bad.length) throw new AppException('VALIDATION_FAILED', undefined, { errors: bad });

    return this.prisma.$transaction(async (tx) => {
      const before = await tx.branchCoverage.findMany({ where: { branchId } });
      await tx.branchCoverage.deleteMany({ where: { branchId } });
      await tx.branchCoverage.createMany({
        data: [...unique.values()].map((i) => ({
          branchId,
          locationId: i.locationId,
          role: i.role,
          createdBy: user.id,
        })),
      });
      const after = await tx.branchCoverage.findMany({ where: { branchId } });
      await this.audit.record(
        { action: 'UPDATE', entity: 'BranchCoverage', entityId: branchId, branchId, before, after },
        tx,
      );
      return tx.branchCoverage.findMany({
        where: { branchId },
        include: { location: { select: { id: true, name: true, state: true, pin: true } } },
      });
    });
  }

  // ------------------------------------------------------------------ holidays
  async listHolidays(q: HolidayListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.HolidayWhereInput = { isActive: true };
    if (q.year) {
      where.date = {
        gte: new Date(`${q.year}-01-01T00:00:00Z`),
        lte: new Date(`${q.year}-12-31T00:00:00Z`),
      };
    }
    if (q.scope === 'company') Object.assign(where, { zoneId: null, branchId: null });
    if (q.scope === 'zone') where.zoneId = { not: null };
    if (q.scope === 'branch') where.branchId = { not: null };
    if (q.zoneId) where.zoneId = q.zoneId;
    if (q.branchId) where.branchId = q.branchId;
    const orderBy = parseSort(q.sort, ['date', 'name'], [{ date: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.holiday.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          zone: { select: { id: true, code: true, name: true } },
          branch: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.holiday.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async createHoliday(dto: CreateHolidayDto, user: AuthUser) {
    if (dto.zoneId && dto.branchId) throw this.fieldError('INVALID_FORMAT', 'branchId');
    const date = new Date(`${dto.date}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dto.date)
      throw this.fieldError('INVALID_FORMAT', 'date');
    if (dto.zoneId) await this.mustFind(this.prisma.zone.findUnique({ where: { id: dto.zoneId } }));
    if (dto.branchId) {
      assertBranchVisible(user, dto.branchId);
      await this.mustFind(this.prisma.branch.findUnique({ where: { id: dto.branchId } }));
    }
    // overlapping holidays are merged: the same date for the same scope is a duplicate
    const dup = await this.prisma.holiday.findFirst({
      where: { date, zoneId: dto.zoneId ?? null, branchId: dto.branchId ?? null, isActive: true },
    });
    if (dup)
      throw new AppException('DUPLICATE', undefined, {
        errors: [{ field: 'date', code: 'UNIQUE' }],
      });
    return this.prisma.audited.holiday.create({
      data: {
        date,
        name: dto.name,
        zoneId: dto.zoneId,
        branchId: dto.branchId,
        createdBy: user.id,
      },
    });
  }

  /** DELETE /holidays/:id: history is kept, the holiday is deactivated. */
  async deactivateHoliday(id: string): Promise<void> {
    const h = await this.mustFind(this.prisma.holiday.findUnique({ where: { id } }));
    if (h.isActive)
      await this.prisma.audited.holiday.update({ where: { id }, data: { isActive: false } });
  }
}
