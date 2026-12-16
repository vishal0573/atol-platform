import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  LookupBranchQueryDto,
  LookupPageQueryDto,
  LookupReasonQueryDto,
  LookupRegionQueryDto,
  LookupRouteQueryDto,
  LookupVehicleTypeQueryDto,
} from './dto/lookups.dto';
import { LocationsService } from './locations.service';

/** Lightweight lookup row: only what a select needs. `name` is the English text, `nameHi` the Hindi one when one exists. */
export interface LookupItem {
  id: string;
  code: string | null;
  name: string;
  nameHi: string | null;
  [extra: string]: unknown;
}

/**
 * Read-only picker data for every staff user (no `masters.view` / `org.view` needed). Contains no confidential
 * field; branches and regions follow the caller's data scope so a branch user only picks branches they may use.
 */
@Injectable()
export class LookupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly locations: LocationsService,
  ) {}

  /** Company and vertical scope pick from every branch (the vertical limits employees, not the branch master). */
  private seesAll(user: AuthUser): boolean {
    return user.scope.company || user.scope.scope === 'VERTICAL';
  }

  private active(q: { isActive?: boolean }) {
    return q.isActive ?? true;
  }

  async branches(q: LookupBranchQueryDto, user: AuthUser): Promise<Page<LookupItem>> {
    const where: Prisma.BranchWhereInput = {
      isActive: this.active(q),
      ...(this.seesAll(user) ? {} : { id: { in: user.scope.branchIds } }),
      ...(q.regionId ? { regionId: q.regionId } : {}),
      ...(q.q
        ? {
            OR: [
              { name: { contains: q.q, mode: 'insensitive' } },
              { code: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        where,
        orderBy: { name: 'asc' },
        ...toSkipTake(q),
        select: { id: true, code: true, name: true, regionId: true },
      }),
      this.prisma.branch.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        nameHi: null,
        regionId: r.regionId,
      })),
      total,
      q,
    );
  }

  async regions(q: LookupRegionQueryDto, user: AuthUser): Promise<Page<LookupItem>> {
    const scoped: Prisma.RegionWhereInput = this.seesAll(user)
      ? {}
      : {
          OR: [
            { id: { in: user.scope.regionIds } },
            { branches: { some: { id: { in: user.scope.branchIds } } } },
          ],
        };
    const where: Prisma.RegionWhereInput = {
      AND: [
        scoped,
        { isActive: this.active(q) },
        q.q
          ? {
              OR: [
                { name: { contains: q.q, mode: 'insensitive' } },
                { code: { contains: q.q, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.region.findMany({
        where,
        orderBy: { name: 'asc' },
        ...toSkipTake(q),
        select: { id: true, code: true, name: true },
      }),
      this.prisma.region.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({ id: r.id, code: r.code, name: r.name, nameHi: null })),
      total,
      q,
    );
  }

  async vehicleTypes(q: LookupVehicleTypeQueryDto): Promise<Page<LookupItem>> {
    const where: Prisma.VehicleTypeWhereInput = {
      isActive: this.active(q),
      ...(q.category ? { category: q.category } : {}),
      ...(q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vehicleType.findMany({
        where,
        orderBy: [{ category: 'asc' }, { lengthFt: 'asc' }, { name: 'asc' }],
        ...toSkipTake(q),
        select: { id: true, category: true, name: true, isActive: true, cargoClass: true },
      }),
      this.prisma.vehicleType.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({
        id: r.id,
        code: null,
        name: r.name,
        nameHi: null,
        category: r.category,
        cargoClass: r.cargoClass,
        isActive: r.isActive,
      })),
      total,
      q,
    );
  }

  async reasonCodes(q: LookupReasonQueryDto): Promise<Page<LookupItem>> {
    const where: Prisma.ReasonCodeWhereInput = {
      isActive: this.active(q),
      ...(q.type ? { type: q.type } : {}),
      ...(q.q
        ? {
            OR: [
              { label: { contains: q.q, mode: 'insensitive' } },
              { labelHi: { contains: q.q } },
              { code: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.reasonCode.findMany({
        where,
        orderBy: [{ type: 'asc' }, { label: 'asc' }],
        ...toSkipTake(q),
        select: { id: true, type: true, code: true, label: true, labelHi: true },
      }),
      this.prisma.reasonCode.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.label,
        nameHi: r.labelHi,
        type: r.type,
      })),
      total,
      q,
    );
  }

  /** Typo- and alias-tolerant (same search as the master); `matchedAlias` tells which spelling hit. */
  async locationsLookup(q: LookupPageQueryDto): Promise<Page<LookupItem>> {
    const page = (await this.locations.search({ ...q, isActive: this.active(q) })) as Page<{
      id: string;
      name: string;
      state: string;
      district: string | null;
      pin: string | null;
      matchedAlias?: string | null;
    }>;
    return {
      ...page,
      data: page.data.map((l) => ({
        id: l.id,
        code: null,
        name: l.name,
        nameHi: null,
        state: l.state,
        district: l.district,
        pin: l.pin,
        matchedAlias: l.matchedAlias ?? null,
      })),
    };
  }

  async routes(q: LookupRouteQueryDto): Promise<Page<LookupItem>> {
    const term = q.q?.trim();
    const where: Prisma.RouteWhereInput = {
      isActive: this.active(q),
      ...(q.originId ? { originId: q.originId } : {}),
      ...(q.destinationId ? { destinationId: q.destinationId } : {}),
      ...(term
        ? {
            OR: [
              { origin: { name: { contains: term, mode: 'insensitive' } } },
              { destination: { name: { contains: term, mode: 'insensitive' } } },
              { origin: { aliases: { has: term } } },
              { destination: { aliases: { has: term } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.route.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...toSkipTake(q),
        select: {
          id: true,
          distanceKm: true,
          returnRouteId: true,
          transitDays: true,
          notifyReturnVendors: true,
          isActive: true,
          origin: { select: { id: true, name: true, state: true } },
          destination: { select: { id: true, name: true, state: true } },
        },
      }),
      this.prisma.route.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({
        id: r.id,
        code: null,
        name: `${r.origin.name} → ${r.destination.name}`,
        nameHi: null,
        origin: r.origin,
        destination: r.destination,
        distanceKm: r.distanceKm === null ? null : Number(r.distanceKm),
        returnRouteId: r.returnRouteId,
        transitDays: r.transitDays,
        notifyReturnVendors: r.notifyReturnVendors,
        isActive: r.isActive,
      })),
      total,
      q,
    );
  }
}
