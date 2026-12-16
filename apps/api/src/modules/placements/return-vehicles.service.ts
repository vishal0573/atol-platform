import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { ScopeService } from '../../common/scope';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import { suggestReturnVehicles } from './domain/return-load';
import { PlacementsService } from './placements.service';

/** Allocation lines that mean "the vehicle is on its way or has been loaded" (not pending, backed out or cancelled). */
const RUNNING_LINES = ['CONFIRMED', 'COMPLETED'] as const;
const LOOKBACK_DAYS = 31; // longest transit (30) plus a day
const MAX_CANDIDATES = 500;

/** Return-load suggestions: running vehicles that reach a placement's origin around its loading date. */
@Injectable()
export class ReturnVehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placements: PlacementsService,
    private readonly settings: SettingsService,
    private readonly blacklist: BlacklistLookupService,
    private readonly scope: ScopeService,
  ) {}

  async list(placementId: string, user: AuthUser) {
    const target = await this.placements.loadVisible(user, placementId);
    const windowDays = await this.settings.get('matching.returnLoadWindowDays', {
      branchId: target.branchId,
    });
    const dayMs = 86_400_000;
    const from = new Date(target.loadingAt.getTime() - (windowDays + LOOKBACK_DAYS) * dayMs);
    const to = new Date(target.loadingAt.getTime() + windowDays * dayMs);
    const rows = await this.prisma.placementAllocation.findMany({
      where: {
        status: { in: [...RUNNING_LINES] },
        vehicleId: { not: null },
        placementId: { not: target.id },
        placement: {
          deletedAt: null,
          status: { notIn: ['CANCELLED', 'FAILED', 'DRAFT'] },
          loadingAt: { gte: from, lte: to },
          route: { destinationId: target.route.origin.id, transitDays: { not: null } },
        },
      },
      orderBy: { placement: { loadingAt: 'desc' } },
      take: MAX_CANDIDATES,
      select: {
        vehicleId: true,
        vendorId: true,
        vehicle: {
          select: {
            regNo: true,
            vehicleTypeId: true,
            vehicleType: { select: { id: true, name: true } },
            ownerVendorId: true,
          },
        },
        vendor: { select: { id: true, firm: true, type: true } },
        placement: {
          select: {
            number: true,
            branchId: true,
            loadingAt: true,
            route: {
              select: {
                transitDays: true,
                origin: { select: { id: true, name: true } },
                destination: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
    // the running placement route must end at this placement origin
    const originId = target.route.origin.id;
    const allocatedHere = new Set(
      target.placementAllocations
        .filter((a) => !['BACKED_OUT', 'CANCELLED'].includes(a.status))
        .map((a) => a.vehicleId)
        .filter((v): v is string => !!v),
    );
    const usable = rows.filter(
      (r) =>
        r.vehicleId &&
        r.vehicle &&
        !allocatedHere.has(r.vehicleId) &&
        r.placement.route.destination.id === originId,
    );
    const vehicleIds = [...new Set(usable.map((r) => r.vehicleId as string))];
    const vendorIds = [
      ...new Set(usable.flatMap((r) => [r.vendorId, r.vehicle?.ownerVendorId]).filter(Boolean)),
    ] as string[];
    const [blockedVehicles, blockedVendors, committed] = await Promise.all([
      this.blacklist.blockedIds(['VEHICLE'], vehicleIds),
      this.blacklist.blockedIds(['VENDOR', 'OWNER'], vendorIds),
      // already booked on another load out of this origin around the same date: not free for this one
      this.prisma.placementAllocation.findMany({
        where: {
          vehicleId: { in: vehicleIds },
          status: { in: ['SELECTED', 'CONFIRMED'] },
          placementId: { not: target.id },
          placement: {
            deletedAt: null,
            status: { notIn: ['CANCELLED', 'FAILED'] },
            loadingAt: {
              gte: new Date(target.loadingAt.getTime() - windowDays * dayMs),
              lte: to,
            },
            route: { originId },
          },
        },
        select: { vehicleId: true },
      }),
    ]);
    const bookedElsewhere = new Set(committed.map((c) => c.vehicleId));
    const candidates = usable
      .filter(
        (r) =>
          !blockedVehicles.has(r.vehicleId as string) &&
          !bookedElsewhere.has(r.vehicleId) &&
          !(r.vendorId && blockedVendors.has(r.vendorId)) &&
          !(r.vehicle?.ownerVendorId && blockedVendors.has(r.vehicle.ownerVendorId)),
      )
      .map((r) => ({
        vehicleId: r.vehicleId as string,
        vehicleTypeId: r.vehicle!.vehicleTypeId,
        destinationLocationId: r.placement.route.destination.id,
        loadingAt: r.placement.loadingAt,
        transitDays: r.placement.route.transitDays,
        row: r,
      }));
    const matches = suggestReturnVehicles(
      {
        originLocationId: originId,
        loadingAt: target.loadingAt,
        vehicleTypeId: target.vehicleType.id,
      },
      candidates,
      windowDays,
    );
    return {
      windowDays,
      data: matches.map((m) => ({
        vehicleId: m.vehicleId,
        vehicleNumber: m.row.vehicle!.regNo,
        vehicleType: m.row.vehicle!.vehicleType,
        vendor: m.row.vendor
          ? { id: m.row.vendor.id, name: m.row.vendor.firm, type: m.row.vendor.type }
          : null,
        // matching runs across branches; another branch's placement number stays hidden (security review)
        sourcePlacementNumber: this.scope.canAccessBranch(user, m.row.placement.branchId)
          ? m.row.placement.number
          : null,
        route: {
          from: m.row.placement.route.origin,
          to: m.row.placement.route.destination,
        },
        expectedArrival: m.expectedArrival.toISOString(),
        sameVehicleType: m.sameVehicleType,
      })),
    };
  }
}
