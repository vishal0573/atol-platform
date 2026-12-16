import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SettingsService } from '../../config/settings.service';
import { BlacklistLookupService } from '../blacklist-lookup.service';
import { computeMatch } from './matching.rules';
import type {
  MatchContext,
  MatchInput,
  MatchRecipient,
  MatchResult,
  MatchSettings,
  VendorRow,
} from './matching.types';

const vendorSelect = {
  id: true,
  type: true,
  status: true,
  isActive: true,
  deletedAt: true,
  appStatus: true,
  score: true,
  lastActivityAt: true,
  vendorContacts: { select: { isActive: true, waOptInAt: true, waOptOutAt: true } },
} as const;

type VendorDb = {
  id: string;
  type: VendorRow['type'];
  status: VendorRow['status'];
  isActive: boolean;
  deletedAt: Date | null;
  appStatus: VendorRow['appStatus'];
  score: { toString(): string } | null;
  lastActivityAt: Date | null;
  vendorContacts: VendorRow['contacts'];
};

const toVendorRow = (v: VendorDb): VendorRow => ({
  id: v.id,
  type: v.type,
  status: v.status,
  isActive: v.isActive,
  deletedAt: v.deletedAt,
  appStatus: v.appStatus,
  score: v.score === null ? null : Number(v.score),
  lastActivityAt: v.lastActivityAt,
  contacts: v.vendorContacts,
});

/**
 * Matching engine (ATOL-304 / ATOL-327, M05, doc 04 section 5): who hears about a requirement.
 * Loads the data, then hands it to the pure rules in `matching.rules.ts`.
 */
@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly blacklist: BlacklistLookupService,
  ) {}

  /** Ordered recipients: own fleet, then owners, brokers, broker-cum-owners (see `matchDetailed` for warnings). */
  async match(input: MatchInput): Promise<MatchRecipient[]> {
    return (await this.matchDetailed(input)).recipients;
  }

  /** Same as `match`, plus the vendors cut by the recipient limit and warnings (NO_VENDOR_MATCH, RECIPIENT_LIMIT). */
  async matchDetailed(input: MatchInput): Promise<MatchResult> {
    return computeMatch(await this.buildContext(input));
  }

  private async loadSettings(branchId: string): Promise<MatchSettings> {
    const ctx = { branchId };
    const [
      maxVendorRecipients,
      ownFleetFirst,
      includeReturnRoute,
      regionFallback,
      preferApprovedFirst,
      includeLinkedOwners,
    ] = await Promise.all([
      this.settings.get('matching.maxVendorRecipients', ctx),
      this.settings.get('matching.ownFleetFirst', ctx),
      this.settings.get('matching.includeReturnRoute', ctx),
      this.settings.get('matching.regionFallback', ctx),
      this.settings.get('matching.preferApprovedFirst', ctx),
      this.settings.get('matching.includeLinkedOwners', ctx),
    ]);
    return {
      maxVendorRecipients,
      ownFleetFirst,
      includeReturnRoute,
      regionFallback,
      preferApprovedFirst,
      includeLinkedOwners,
    };
  }

  /** Regions of the branches that serve or are based at a location (doc 04: regionsOf). */
  private async regionsOf(locationId: string): Promise<Set<string>> {
    const rows = await this.prisma.branch.findMany({
      where: {
        isActive: true,
        OR: [{ locationId }, { branchCoverages: { some: { locationId } } }],
      },
      select: { regionId: true },
    });
    return new Set(rows.map((r) => r.regionId));
  }

  /** Own-fleet vehicles that could serve the leg (empty when own fleet is not checked first). */
  private async loadOwnVehicles(input: MatchInput, ownFleetFirst: boolean) {
    if (!ownFleetFirst) return [];
    return this.prisma.vehicle.findMany({
      where: {
        isOwnFleet: true,
        isActive: true,
        deletedAt: null,
        verifiedAt: { not: null },
        vehicleTypeId: input.vehicleTypeId,
        OR: [
          { homeBranchId: input.branchId },
          { currentLocationId: input.fromLocationId },
          { homeBranch: { locationId: input.fromLocationId } },
        ],
      },
      select: {
        id: true,
        vehicleTypeId: true,
        isOwnFleet: true,
        isActive: true,
        deletedAt: true,
        status: true,
        homeBranchId: true,
        currentLocationId: true,
        updatedAt: true,
        homeBranch: { select: { locationId: true } },
        ownFleetStatusLogs: {
          select: { status: true, fromAt: true, toAt: true, createdAt: true },
          orderBy: { fromAt: 'desc' },
          take: 50,
        },
      },
    });
  }

  async buildContext(input: MatchInput, now: Date = new Date()): Promise<MatchContext> {
    // Settings, the route (and its reverse), and the regions of both ends do not depend on each other: one round of
    // reads instead of five (ATOL-702, D-LT-1).
    const [globalSettings, route, swapped, originRegions, destRegions] = await Promise.all([
      this.loadSettings(input.branchId),
      this.prisma.route.findUnique({
        where: {
          originId_destinationId: {
            originId: input.fromLocationId,
            destinationId: input.toLocationId,
          },
        },
        select: { id: true, isActive: true, returnRouteId: true, notifyReturnVendors: true },
      }),
      // No linked return route: derive the reverse by swapping origin and destination (M05-07 #2).
      this.prisma.route.findUnique({
        where: {
          originId_destinationId: {
            originId: input.toLocationId,
            destinationId: input.fromLocationId,
          },
        },
        select: { id: true },
      }),
      this.regionsOf(input.fromLocationId),
      this.regionsOf(input.toLocationId),
    ]);
    // The route master can switch the return-route vendors off for one route (admin tick, D-115).
    const settings =
      route?.notifyReturnVendors === false
        ? { ...globalSettings, includeReturnRoute: false }
        : globalSettings;
    const reverse = route?.returnRouteId ? { id: route.returnRouteId } : swapped;
    const routeId = route?.isActive === false ? null : (route?.id ?? null);
    const returnRouteId = reverse?.id ?? null;

    const ownVehiclesP = this.loadOwnVehicles(input, settings.ownFleetFirst);
    ownVehiclesP.catch(() => undefined); // awaited below

    // vendor_routes that can possibly match; the pure rules re-check every condition
    const or: object[] = [];
    const routeIds = [routeId, settings.includeReturnRoute ? returnRouteId : null].filter(
      (x): x is string => !!x,
    );
    if (routeIds.length) or.push({ routeId: { in: routeIds } });
    if (settings.regionFallback) {
      const o = [...originRegions];
      const d = [...destRegions];
      or.push({ routeId: null, originRegionId: { in: [...o, ...d] } });
      or.push({ routeId: null, destRegionId: { in: [...o, ...d] } });
    }
    const vendorRoutes = or.length
      ? await this.prisma.vendorRoute.findMany({
          where: {
            isActive: true,
            OR: or,
            vendor: { status: 'ACTIVE', isActive: true, deletedAt: null },
          },
          select: {
            routeId: true,
            originRegionId: true,
            destRegionId: true,
            vehicleTypeIds: true,
            approvedBranchId: true,
            isPreferred: true,
            isActive: true,
            vendor: { select: vendorSelect },
          },
        })
      : [];

    const brokerIds = [
      ...new Set(vendorRoutes.filter((r) => r.vendor.type !== 'OWNER').map((r) => r.vendor.id)),
    ];
    const links = brokerIds.length
      ? await this.prisma.ownerBrokerLink.findMany({
          where: { isActive: true, brokerId: { in: brokerIds } },
          select: { ownerId: true, brokerId: true },
        })
      : [];
    const routedVendorIds = new Set(vendorRoutes.map((r) => r.vendor.id));
    const linkedOwnerIds = [...new Set(links.map((l) => l.ownerId))].filter(
      (id) => !routedVendorIds.has(id),
    );
    const linkedOwners =
      settings.includeLinkedOwners && linkedOwnerIds.length
        ? await this.prisma.vendor.findMany({
            where: {
              id: { in: linkedOwnerIds },
              status: 'ACTIVE',
              isActive: true,
              deletedAt: null,
            },
            select: vendorSelect,
          })
        : [];

    const ownVehicles = await ownVehiclesP;
    const vendorIdsAll = [
      ...new Set([...vendorRoutes.map((r) => r.vendor.id), ...linkedOwners.map((o) => o.id)]),
    ];
    const [blockedVendorIds, blockedVehicleIds] = await Promise.all([
      this.blacklist.vendorsBlocked(vendorIdsAll, now),
      this.blacklist.vehiclesBlocked(
        ownVehicles.map((v) => v.id),
        now,
      ),
    ]);

    return {
      input,
      settings,
      now,
      routeId,
      returnRouteId,
      originRegionIds: originRegions,
      destRegionIds: destRegions,
      ownVehicles: ownVehicles.map((v) => ({
        id: v.id,
        vehicleTypeId: v.vehicleTypeId,
        isOwnFleet: v.isOwnFleet,
        isActive: v.isActive,
        deletedAt: v.deletedAt,
        status: v.status,
        homeBranchId: v.homeBranchId,
        currentLocationId: v.currentLocationId,
        homeBranchLocationId: v.homeBranch?.locationId ?? null,
        statusSince: v.updatedAt,
        logs: v.ownFleetStatusLogs,
      })),
      vendorRoutes: vendorRoutes.map((r) => ({
        routeId: r.routeId,
        originRegionId: r.originRegionId,
        destRegionId: r.destRegionId,
        vehicleTypeIds: r.vehicleTypeIds,
        approvedBranchId: r.approvedBranchId,
        isPreferred: r.isPreferred,
        isActive: r.isActive,
        vendor: toVendorRow(r.vendor as unknown as VendorDb),
      })),
      links,
      linkedOwners: linkedOwners.map((o) => toVendorRow(o as unknown as VendorDb)),
      blockedVendorIds,
      blockedVehicleIds,
    };
  }
}
