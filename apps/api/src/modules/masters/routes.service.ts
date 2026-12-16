import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MapsDistanceService } from '../maps/maps-distance.service';
import {
  CreateRouteDto,
  PutStopsDto,
  ResolveRouteDto,
  RouteListQueryDto,
  UpdateRouteDto,
} from './dto/masters.dto';

export const MAX_STOPS = 5;

const routeInclude = {
  origin: { select: { id: true, name: true, state: true } },
  destination: { select: { id: true, name: true, state: true } },
  routeStops: {
    orderBy: { seq: 'asc' as const },
    include: { location: { select: { id: true, name: true, state: true } } },
  },
} satisfies Prisma.RouteInclude;

@Injectable()
export class RoutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly maps?: MapsDistanceService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  async list(q: RouteListQueryDto): Promise<Page<unknown>> {
    const term = q.q?.trim();
    const where: Prisma.RouteWhereInput = {
      ...(q.originId ? { originId: q.originId } : {}),
      ...(q.destinationId ? { destinationId: q.destinationId } : {}),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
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
    const orderBy = parseSort(q.sort, ['createdAt', 'distanceKm'], [{ createdAt: 'desc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.route.findMany({ where, orderBy, ...toSkipTake(q), include: routeInclude }),
      this.prisma.route.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async get(id: string) {
    const r = await this.prisma.route.findUnique({
      where: { id },
      include: {
        ...routeInclude,
        returnRoute: { select: { id: true, originId: true, destinationId: true } },
      },
    });
    if (!r) throw new AppException('NOT_FOUND');
    return r;
  }

  /** Both ends (and every stop) must exist and be active; origin != destination; stops unique, max 5. */
  private async validateEnds(
    originId: string,
    destinationId: string,
    stops: string[],
  ): Promise<void> {
    if (originId === destinationId)
      throw this.invalid({
        field: 'destinationId',
        code: 'SAME_VALUE',
        params: { other: 'originId' },
      });
    if (stops.length > MAX_STOPS)
      throw this.invalid({
        field: 'stopLocationIds',
        code: 'MAX_LENGTH',
        params: { max: MAX_STOPS },
      });
    if (
      new Set(stops).size !== stops.length ||
      stops.includes(originId) ||
      stops.includes(destinationId)
    )
      throw this.invalid({ field: 'stopLocationIds', code: 'DUPLICATE_IN_FILE' });
    const ids = [originId, destinationId, ...stops];
    const found = await this.prisma.location.findMany({
      where: { id: { in: ids } },
      select: { id: true, isActive: true },
    });
    const byId = new Map(found.map((f) => [f.id, f]));
    const errors: RawFieldError[] = [];
    const check = (id: string, field: string) => {
      const l = byId.get(id);
      if (!l) errors.push({ field, code: 'REF_NOT_FOUND' });
      else if (!l.isActive) errors.push({ field, code: 'REF_INACTIVE' });
    };
    check(originId, 'originId');
    check(destinationId, 'destinationId');
    stops.forEach((s, i) => check(s, `stopLocationIds[${i}]`));
    if (errors.length) throw this.invalid(...errors);
  }

  async create(dto: CreateRouteDto, user: AuthUser) {
    const stops = dto.stopLocationIds ?? [];
    await this.validateEnds(dto.originId, dto.destinationId, stops);
    const dup = await this.prisma.route.findUnique({
      where: {
        originId_destinationId: { originId: dto.originId, destinationId: dto.destinationId },
      },
    });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { id: dup.id },
        { errors: [{ field: 'destinationId', code: 'UNIQUE' }] },
      );

    const manual =
      dto.distanceKm !== undefined ? { distanceKm: dto.distanceKm, distanceSource: 'MANUAL' } : {};
    const id = await this.prisma.$transaction(async (tx) => {
      const forward = await tx.route.create({
        data: {
          originId: dto.originId,
          destinationId: dto.destinationId,
          createdBy: user.id,
          ...manual,
          ...(dto.transitDays !== undefined ? { transitDays: dto.transitDays } : {}),
          ...(dto.notifyReturnVendors !== undefined
            ? { notifyReturnVendors: dto.notifyReturnVendors }
            : {}),
          routeStops: {
            create: stops.map((locationId, i) => ({ locationId, seq: i + 1, createdBy: user.id })),
          },
        },
      });
      await this.audit.record(
        { action: 'CREATE', entity: 'Route', entityId: forward.id, after: forward },
        tx,
      );
      if (dto.createReturn) {
        const existing = await tx.route.findUnique({
          where: {
            originId_destinationId: { originId: dto.destinationId, destinationId: dto.originId },
          },
        });
        const back =
          existing ??
          (await tx.route.create({
            data: {
              originId: dto.destinationId,
              destinationId: dto.originId,
              createdBy: user.id,
              routeStops: {
                create: [...stops]
                  .reverse()
                  .map((locationId, i) => ({ locationId, seq: i + 1, createdBy: user.id })),
              },
            },
          }));
        if (!existing)
          await this.audit.record(
            { action: 'CREATE', entity: 'Route', entityId: back.id, after: back },
            tx,
          );
        await tx.route.update({ where: { id: forward.id }, data: { returnRouteId: back.id } });
        await tx.route.update({ where: { id: back.id }, data: { returnRouteId: forward.id } });
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'Route',
            entityId: forward.id,
            before: { returnRouteId: null },
            after: { returnRouteId: back.id },
          },
          tx,
        );
      }
      return forward.id;
    });
    // ATOL-629: fetch the road distance in the background (cached per route; off until the key is set)
    if (dto.distanceKm === undefined) await this.maps?.enqueue(id);
    return this.get(id);
  }

  /**
   * Find-or-create the route for an origin/destination pair (US-M02 route find-or-create). Open to staff who
   * post enquiries or placements, so they never need `masters.manage` for a missing route. A new route is created
   * with its return route and audited like `create`. Returns `created: true` when this call made it.
   */
  async resolve(dto: ResolveRouteDto, user: AuthUser) {
    const allowed = ['masters.manage', 'enquiries.create', 'placements.create'].some((p) =>
      user.permissions.has(p),
    );
    if (!allowed) throw new AppException('FORBIDDEN');
    const find = () =>
      this.prisma.route.findUnique({
        where: {
          originId_destinationId: { originId: dto.originId, destinationId: dto.destinationId },
        },
      });
    let existing = await find();
    let created = false;
    if (!existing) {
      await this.validateEnds(dto.originId, dto.destinationId, []);
      try {
        const route = await this.create({ ...dto, createReturn: true }, user);
        return { ...route, created: true };
      } catch (e) {
        // lost a race with a parallel resolve: use the route that won
        if (!(e instanceof AppException) || e.code !== 'DUPLICATE') throw e;
        existing = await find();
        created = false;
      }
    }
    if (!existing) throw new AppException('NOT_FOUND');
    if (!existing.isActive) throw this.invalid({ field: 'destinationId', code: 'REF_INACTIVE' });
    return { ...(await this.get(existing.id)), created };
  }

  async update(id: string, dto: UpdateRouteDto) {
    const route = await this.prisma.route.findUnique({ where: { id } });
    if (!route) throw new AppException('NOT_FOUND');
    if (dto.returnRouteId) {
      const back = await this.prisma.route.findUnique({ where: { id: dto.returnRouteId } });
      if (!back) throw this.invalid({ field: 'returnRouteId', code: 'REF_NOT_FOUND' });
      if (back.originId !== route.destinationId || back.destinationId !== route.originId)
        throw this.invalid({ field: 'returnRouteId', code: 'INVALID_FORMAT' });
    }
    const data: Prisma.RouteUncheckedUpdateInput = {
      returnRouteId: dto.returnRouteId,
      isActive: dto.isActive,
      transitDays: dto.transitDays,
      notifyReturnVendors: dto.notifyReturnVendors,
      ...(dto.distanceKm !== undefined
        ? { distanceKm: dto.distanceKm, distanceSource: 'MANUAL', distanceFetchedAt: new Date() }
        : {}),
    };
    await this.prisma.audited.route.update({ where: { id }, data });
    return this.get(id);
  }

  async getStops(id: string) {
    const r = await this.get(id);
    return r.routeStops;
  }

  async putStops(id: string, dto: PutStopsDto, user: AuthUser) {
    const route = await this.prisma.route.findUnique({ where: { id } });
    if (!route) throw new AppException('NOT_FOUND');
    await this.validateEnds(route.originId, route.destinationId, dto.locationIds);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.routeStop.findMany({
        where: { routeId: id },
        orderBy: { seq: 'asc' },
      });
      await tx.routeStop.deleteMany({ where: { routeId: id } });
      if (dto.locationIds.length)
        await tx.routeStop.createMany({
          data: dto.locationIds.map((locationId, i) => ({
            routeId: id,
            locationId,
            seq: i + 1,
            createdBy: user.id,
          })),
        });
      const after = await tx.routeStop.findMany({
        where: { routeId: id },
        orderBy: { seq: 'asc' },
      });
      await this.audit.record(
        { action: 'UPDATE', entity: 'RouteStop', entityId: id, before, after },
        tx,
      );
    });
    return this.getStops(id);
  }

  /** Cached distance. Recalculation is queued through the Google Maps integration (ATOL-629) and answers PROVIDER_UNAVAILABLE while it is disabled. */
  async distance(id: string, refresh: boolean, user: AuthUser) {
    const r = await this.prisma.route.findUnique({ where: { id } });
    if (!r) throw new AppException('NOT_FOUND');
    if (refresh) {
      if (!user.permissions.has('masters.manage')) throw new AppException('FORBIDDEN');
      if (!this.maps?.enabled) throw new AppException('PROVIDER_UNAVAILABLE');
      await this.maps.enqueue(id, true);
    }
    return {
      routeId: r.id,
      distanceKm: r.distanceKm === null ? null : Number(r.distanceKm),
      source: r.distanceSource,
      fetchedAt: r.distanceFetchedAt,
    };
  }
}
