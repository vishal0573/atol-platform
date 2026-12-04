import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Channel, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import {
  includeRmCopy,
  internalChannel,
  reachesRmAndZh,
  RequirementType,
  vendorsAllowed,
} from './domain/distribution-rules';
import {
  MATCHING_SERVICE,
  MatchedRecipient,
  MatchingPort,
  MESSAGING_SERVICE,
  MessagingPort,
  RequirementKind,
  RequirementMessage,
} from './ports';

export interface RequirementDescriptor {
  kind: RequirementKind;
  id: string;
  number: string;
  version: number;
  type: RequirementType;
  duration: 'IMMEDIATE' | 'M3' | 'M6' | 'M12' | 'CUSTOM';
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  branchId: string;
  legs: { routeId: string; vehicleTypeId: string; loadingAt: Date }[];
}

export interface RecipientDraft {
  /** Stable key used by the UI to remove a row before sending: `VENDOR:<id>`, `BRANCH:<id>`, `EMPLOYEE:<id>`. */
  key: string;
  kind: 'VENDOR' | 'BRANCH' | 'EMPLOYEE';
  vendorId?: string;
  branchId?: string;
  employeeId?: string;
  channel: Channel;
  rank: number;
  label: string;
  source?: string;
  reason?: string;
  firm?: string;
  mobile?: string;
  matchTrace?: unknown;
}

export interface RecipientPreview {
  recipients: RecipientDraft[];
  ownFleetOffers: { vehicleId: string; reason: string }[];
  warnings: string[];
  vendorsAllowed: boolean;
}

const keyOf = (kind: string, id: string) => `${kind}:${id}`;

/**
 * Computes, freezes and announces the recipients of an enquiry or placement (M03 US-06, M04 US-02, M05 matching).
 * Vendor matching and message sending live in other modules and are reached through ports.
 */
@Injectable()
export class DistributionService {
  private readonly logger = new Logger(DistributionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly blacklist: BlacklistLookupService,
    @Optional() @Inject(MATCHING_SERVICE) private readonly matching?: MatchingPort,
    @Optional() @Inject(MESSAGING_SERVICE) private readonly messaging?: MessagingPort,
  ) {}

  /** The list the user reviews before posting (nothing is stored). `canSeeNumbers` = supply.view_eligible_vendors (R-27). */
  async preview(desc: RequirementDescriptor, user?: AuthUser): Promise<RecipientPreview> {
    const warnings: string[] = [];
    const drafts = new Map<string, RecipientDraft>();
    const add = (d: Omit<RecipientDraft, 'key' | 'rank'>) => {
      const key = keyOf(d.kind, (d.vendorId ?? d.branchId ?? d.employeeId) as string);
      if (!drafts.has(key)) drafts.set(key, { ...d, key, rank: drafts.size + 1 });
    };
    const internal = internalChannel(desc.type, desc.duration);
    const allowVendors = vendorsAllowed(desc.type, desc.duration);

    const routeIds = [...new Set(desc.legs.map((l) => l.routeId))];
    const routes = await this.prisma.route.findMany({
      where: { id: { in: routeIds } },
      select: { id: true, originId: true, destinationId: true },
    });
    // Matching does not depend on the branch lookups below: start it now, once per leg, and collect it after them
    // (ATOL-702, D-LT-1: the post waited for about a dozen sequential round trips before matching even began).
    const matching = this.matching;
    const shared = new Map<string, ReturnType<MatchingPort['match']>>();
    const matchRuns =
      allowVendors && matching
        ? desc.legs.map((leg) => {
            const route = routes.find((r) => r.id === leg.routeId);
            if (!route) return null;
            // legs with the same route, vehicle type and date share one matching run
            const key = `${leg.routeId}|${leg.vehicleTypeId}|${leg.loadingAt.getTime()}`;
            let run = shared.get(key);
            if (!run) {
              run = matching.match({
                fromLocationId: route.originId,
                toLocationId: route.destinationId,
                vehicleTypeId: leg.vehicleTypeId,
                branchId: desc.branchId,
                date: leg.loadingAt,
              });
              shared.set(key, run);
            }
            return run;
          })
        : [];
    for (const m of matchRuns) m?.catch(() => undefined); // surfaced where the results are used
    const origins = [...new Set(routes.map((r) => r.originId))];
    const destinations = [...new Set(routes.map((r) => r.destinationId))];

    // branches: owning, origin; placements also destination and return-vehicle (RETURN_HUB) branches
    const owning = await this.prisma.branch.findUnique({
      where: { id: desc.branchId },
      select: { id: true, name: true },
    });
    if (owning) add({ kind: 'BRANCH', branchId: owning.id, label: owning.name, channel: internal });
    const originBranches = await this.branchesAt(origins);
    if (!originBranches.length) warnings.push('NO_ORIGIN_BRANCH');
    for (const b of originBranches)
      add({ kind: 'BRANCH', branchId: b.id, label: b.name, channel: internal });
    const branchIds = new Set<string>([desc.branchId, ...originBranches.map((b) => b.id)]);
    if (desc.type === 'PLACEMENT') {
      for (const b of await this.branchesAt(destinations)) {
        add({ kind: 'BRANCH', branchId: b.id, label: b.name, channel: internal });
        branchIds.add(b.id);
      }
      for (const b of await this.branchesAt(destinations, 'RETURN_HUB')) {
        add({ kind: 'BRANCH', branchId: b.id, label: b.name, channel: internal });
        branchIds.add(b.id);
      }
    }

    // branch managers (placements), RMs (urgent placements / contract), zonal heads (contract)
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: [...branchIds] } },
      select: {
        managerEmployeeId: true,
        region: { select: { managerEmployeeId: true } },
        zone: { select: { headEmployeeId: true } },
      },
    });
    const employeeIds = new Set<string>();
    for (const b of branches) {
      if (desc.type === 'PLACEMENT' && b.managerEmployeeId) employeeIds.add(b.managerEmployeeId);
      const rm = b.region.managerEmployeeId;
      if (
        rm &&
        ((desc.type === 'PLACEMENT' && includeRmCopy(desc.priority)) ||
          (desc.type !== 'PLACEMENT' && reachesRmAndZh(desc.type, desc.duration)))
      )
        employeeIds.add(rm);
      const zh = b.zone.headEmployeeId;
      if (zh && desc.type !== 'PLACEMENT' && reachesRmAndZh(desc.type, desc.duration))
        employeeIds.add(zh);
    }
    if (employeeIds.size) {
      const emps = await this.prisma.employee.findMany({
        where: { id: { in: [...employeeIds] }, isActive: true, deletedAt: null },
        select: { id: true, name: true },
      });
      for (const e of emps)
        add({ kind: 'EMPLOYEE', employeeId: e.id, label: e.name, channel: 'INAPP' });
    }

    // vendors through matching (own fleet first), never for RFQ / CONTRACT
    const ownFleetOffers: RecipientPreview['ownFleetOffers'] = [];
    if (allowVendors) {
      if (!this.matching) {
        warnings.push('MATCHING_UNAVAILABLE');
      } else {
        const matched = new Map<string, MatchedRecipient>();
        for (const run of matchRuns) {
          if (!run) continue;
          const res = await run;
          for (const w of res.warnings) if (!warnings.includes(w)) warnings.push(w);
          for (const r of res.recipients) {
            if (r.source === 'OWN_FLEET') {
              if (r.vehicleId) ownFleetOffers.push({ vehicleId: r.vehicleId, reason: r.reason });
            } else if (r.vendorId && !matched.has(r.vendorId)) matched.set(r.vendorId, r);
          }
        }
        const vendors = await this.prisma.vendor.findMany({
          where: { id: { in: [...matched.keys()] } },
          select: {
            id: true,
            firm: true,
            appStatus: true,
            vendorContacts: {
              where: { isActive: true },
              orderBy: { isPrimary: 'desc' },
              take: 1,
              select: { mobile: true },
            },
          },
        });
        const byId = new Map(vendors.map((v) => [v.id, v]));
        const showNumbers = !user || user.permissions.has('supply.view_eligible_vendors');
        for (const [vendorId, m] of matched) {
          const v = byId.get(vendorId);
          if (!v) continue;
          add({
            kind: 'VENDOR',
            vendorId,
            label: v.firm,
            firm: v.firm,
            mobile: showNumbers ? v.vendorContacts[0]?.mobile : undefined,
            channel: v.appStatus === 'ACTIVE' ? 'PUSH' : 'WHATSAPP',
            source: m.source,
            reason: m.reason,
            matchTrace: {
              reasons: m.reasons,
              approved: m.approved,
              preferred: m.preferred,
              score: m.score,
            },
          });
        }
        if (!matched.size && !warnings.includes('NO_VENDOR_MATCH'))
          warnings.push('NO_VENDOR_MATCH');
      }
    }
    return {
      recipients: [...drafts.values()],
      ownFleetOffers,
      warnings,
      vendorsAllowed: allowVendors,
    };
  }

  private branchesAt(locationIds: string[], role: 'SERVICE' | 'RETURN_HUB' = 'SERVICE') {
    if (!locationIds.length) return Promise.resolve([] as { id: string; name: string }[]);
    return this.prisma.branch.findMany({
      where: {
        isActive: true,
        OR: [
          ...(role === 'SERVICE' ? [{ locationId: { in: locationIds } }] : []),
          { branchCoverages: { some: { locationId: { in: locationIds }, role } } },
        ],
      },
      select: { id: true, name: true },
    });
  }

  /** Stores the final list once (unique per vendor; branch/employee rows are de-duplicated here). */
  async freeze(
    tx: Prisma.TransactionClient,
    desc: RequirementDescriptor,
    drafts: RecipientDraft[],
    userId: string,
    manual = false,
  ): Promise<string[]> {
    const where = desc.kind === 'ENQUIRY' ? { enquiryId: desc.id } : { placementId: desc.id };
    const existing = await tx.requirementRecipient.findMany({ where });
    const seen = new Set(
      existing.map((e) => keyOf(e.kind, (e.vendorId ?? e.branchId ?? e.employeeId) as string)),
    );
    const created: string[] = [];
    const fresh: Prisma.RequirementRecipientCreateManyInput[] = [];
    for (const d of drafts) {
      if (seen.has(d.key)) {
        // a suppressed row coming back is revived instead of duplicated
        const row = existing.find(
          (e) => keyOf(e.kind, (e.vendorId ?? e.branchId ?? e.employeeId) as string) === d.key,
        );
        if (row?.deliveryStatus === 'SUPPRESSED') {
          await tx.requirementRecipient.update({
            where: { id: row.id },
            data: { deliveryStatus: 'QUEUED', channel: d.channel },
          });
          created.push(row.id);
        }
        continue;
      }
      seen.add(d.key);
      fresh.push({
        ...where,
        kind: d.kind,
        vendorId: d.vendorId,
        branchId: d.branchId,
        employeeId: d.employeeId,
        channel: d.channel,
        rank: d.rank,
        matchTrace: (d.matchTrace ?? undefined) as Prisma.InputJsonValue | undefined,
        addedManually: manual,
        createdBy: userId,
      });
    }
    // one INSERT for the whole list (ATOL-639 load test: 40 to 50 single inserts per post dominated the post latency)
    if (fresh.length) {
      const rows = await tx.requirementRecipient.createManyAndReturn({
        data: fresh,
        select: { id: true },
      });
      created.push(...rows.map((r) => r.id));
    }
    return created;
  }

  /** Vendors added by hand: same guards as matching (type rule, ACTIVE, not blacklisted). */
  async manualVendorDrafts(
    desc: RequirementDescriptor,
    vendorIds: string[],
  ): Promise<RecipientDraft[]> {
    if (!vendorsAllowed(desc.type, desc.duration)) {
      throw new AppException('BROKERS_NOT_ALLOWED_FOR_TYPE', { type: desc.type });
    }
    const vendors = await this.prisma.vendor.findMany({
      where: { id: { in: vendorIds }, deletedAt: null },
      select: { id: true, firm: true, status: true, isActive: true, appStatus: true },
    });
    if (vendors.length !== new Set(vendorIds).size) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'vendorIds', code: 'REF_NOT_FOUND' }],
      });
    }
    const blocked = await this.blacklist.vendorsBlocked(vendorIds);
    const bad = vendors.find((v) => blocked.has(v.id) || v.status === 'BLACKLISTED');
    if (bad) throw new AppException('VENDOR_BLACKLISTED', { vendor: bad.firm });
    const inactive = vendors.find((v) => v.status !== 'ACTIVE' || !v.isActive);
    if (inactive) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'vendorIds', code: 'REF_INACTIVE', params: { vendor: inactive.firm } }],
      });
    }
    return vendors.map((v, i) => ({
      key: keyOf('VENDOR', v.id),
      kind: 'VENDOR' as const,
      vendorId: v.id,
      label: v.firm,
      firm: v.firm,
      channel: v.appStatus === 'ACTIVE' ? ('PUSH' as const) : ('WHATSAPP' as const),
      rank: 1000 + i,
    }));
  }

  /** Hands the stored rows to the messaging module. A provider outage never blocks posting (M04 US-02.4). */
  async notify(
    desc: RequirementDescriptor,
    recipientIds: string[],
    reason: RequirementMessage['reason'],
  ): Promise<void> {
    if (!recipientIds.length) return;
    if (!this.messaging) {
      this.logger.warn(`No messaging module bound: ${recipientIds.length} recipient(s) not sent`);
      return;
    }
    try {
      await this.messaging.enqueueRequirement({
        kind: desc.kind,
        requirementId: desc.id,
        number: desc.number,
        version: desc.version,
        reason,
        priority: desc.priority,
        recipientIds,
      });
    } catch (e) {
      this.logger.error(`Messaging enqueue failed for ${desc.number}: ${String(e)}`);
    }
  }
}
