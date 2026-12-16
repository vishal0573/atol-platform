import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { toPage } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AggregatesService } from '../analytics/aggregates.service';
import { addDays, istDay, monthStart } from '../analytics/domain/period';
import { pct } from '../analytics/domain/kpi';
import { RatesService } from '../rates/rates.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import { vendorRatings } from '../supply/vendor-rating.query';
import { FinderContactDto, FinderSort, VendorFinderQueryDto } from './dto/finder.dto';

/** A vendor row with fewer completed lines than this carries the "low sample" flag. */
export const FINDER_LOW_SAMPLE = 3;

/** First day of the month `n` months before `day`'s month. */
export function monthsBack(day: string, n: number): string {
  let y = Number(day.slice(0, 4));
  let m = Number(day.slice(5, 7)) - n;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

export interface Agg {
  vendorId: string;
  routeId: string;
  lines: number;
  trips: number;
  rateSum: number;
  lowest: number | null;
  lowestAt: Date | null;
  lastAt: Date | null;
  lastRate: number | null;
  quotes: number;
  wins: number;
}

/** Ranking of finder rows; ties fall back to more trips, then the more recent trip (US-M20-04.2). */
export function rankRows<
  T extends {
    lowestPaise?: number | null;
    averagePaise?: number | null;
    lastPaise?: number | null;
    trips: number;
    lastTripAt: Date | null;
    score: number | null;
    firm: string;
  },
>(rows: T[], by: FinderSort): T[] {
  const asc = (a: number | null | undefined, b: number | null | undefined) =>
    (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY);
  const tie = (a: T, b: T) =>
    b.trips - a.trips ||
    (b.lastTripAt?.getTime() ?? 0) - (a.lastTripAt?.getTime() ?? 0) ||
    a.firm.localeCompare(b.firm);
  const key: Record<FinderSort, (a: T, b: T) => number> = {
    lowest: (a, b) => asc(a.lowestPaise, b.lowestPaise),
    average: (a, b) => asc(a.averagePaise, b.averagePaise),
    last: (a, b) => asc(a.lastPaise, b.lastPaise),
    trips: (a, b) => b.trips - a.trips,
    score: (a, b) => (b.score ?? -1) - (a.score ?? -1),
    name: (a, b) => a.firm.localeCompare(b.firm),
  };
  return [...rows].sort((a, b) => key[by](a, b) || tie(a, b));
}

/**
 * Vendor finder (M20 US-M20-04..06, ATOL-521): past vendors of a route and vehicle type from the vendor aggregates
 * (completed placements only, own fleet excluded: the same basis as the rates service). Rates need `rates.view`, phone
 * numbers need `finder.contact`; blacklisted vendors are left out unless the caller may see the blacklist.
 */
@Injectable()
export class VendorFinderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aggs: AggregatesService,
    private readonly rates: RatesService,
    private readonly blacklist: BlacklistLookupService,
    private readonly audit: AuditService,
  ) {}

  private async nearbyRoutes(routeId: string) {
    const r = await this.prisma.route.findUnique({
      where: { id: routeId },
      select: {
        originId: true,
        destinationId: true,
        origin: { select: { state: true } },
        destination: { select: { state: true } },
      },
    });
    if (!r) throw new AppException('NOT_FOUND');
    const rows = await this.prisma.route.findMany({
      where: {
        id: { not: routeId },
        isActive: true,
        OR: [
          { originId: r.destinationId, destinationId: r.originId },
          { originId: r.originId, destination: { is: { state: r.destination.state } } },
          { destinationId: r.destinationId, origin: { is: { state: r.origin.state } } },
        ],
      },
      take: 30,
      select: {
        id: true,
        origin: { select: { name: true } },
        destination: { select: { name: true } },
      },
    });
    return rows.map((x) => ({ id: x.id, label: `${x.origin.name} - ${x.destination.name}` }));
  }

  async search(user: AuthUser, q: VendorFinderQueryDto, now: Date = new Date()) {
    // the finder is a staff tool; a partner token must never reach another vendor's history or numbers
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    const sort = q.rank ?? 'lowest';
    const showRates = canSeeVendorRate(user);
    if (!showRates && ['lowest', 'average', 'last'].includes(sort))
      throw new AppException('FIELD_NOT_ALLOWED', undefined, {
        errors: [{ field: 'rank', code: 'UNKNOWN_FIELD' }],
      });
    if (
      q.branchId &&
      user.type === 'STAFF' &&
      !user.scope.company &&
      !user.scope.branchIds.includes(q.branchId)
    )
      throw new AppException('FORBIDDEN');
    const showContact = user.permissions.has('finder.contact');
    const mayFlag = !!q.includeBlacklisted && user.permissions.has('blacklist.view');

    const months = q.months ?? 3;
    const today = istDay(now);
    const toMonth = monthStart(today);
    const fromMonth = months <= 1 ? toMonth : monthsBack(today, months);

    const near = q.nearby ? await this.nearbyRoutes(q.routeId) : [];
    const aggs = await this.aggs.vendorRoutes({
      routeIds: [q.routeId, ...near.map((n) => n.id)],
      vehicleTypeId: q.vehicleTypeId,
      fromMonth,
      toMonth,
      branchIds: q.branchId ? [q.branchId] : undefined,
    });
    // main route wins over a nearby route for the same vendor; nearby rows keep the best (lowest) route
    const byVendor = new Map<string, { agg: Agg; nearby: boolean }>();
    for (const a of aggs) {
      if (a.routeId !== q.routeId) continue;
      byVendor.set(a.vendorId, { agg: a, nearby: false });
    }
    for (const a of aggs) {
      if (a.routeId === q.routeId || byVendor.has(a.vendorId)) continue;
      const cur = byVendor.get(a.vendorId);
      if (!cur || (a.lowest ?? Infinity) < (cur.agg.lowest ?? Infinity))
        byVendor.set(a.vendorId, { agg: a, nearby: true });
    }
    const vendorIds = [...byVendor.keys()];
    const vendors = vendorIds.length
      ? await this.prisma.vendor.findMany({
          where: {
            id: { in: vendorIds },
            deletedAt: null,
            ...(q.vendorType ? { type: q.vendorType } : {}),
            ...(q.q ? { firm: { contains: q.q, mode: 'insensitive' } } : {}),
          },
          select: {
            id: true,
            firm: true,
            code: true,
            type: true,
            status: true,
            isActive: true,
            appStatus: true,
            score: true,
            baseLocation: { select: { name: true } },
            vendorContacts: {
              where: { isActive: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
              select: { mobile: true, whatsapp: true, waOptOutAt: true },
            },
          },
        })
      : [];
    const blocked = await this.blacklist.vendorsBlocked(vendors.map((v) => v.id));
    const routeLabel = new Map(near.map((n) => [n.id, n.label]));

    const rows = vendors
      .filter((v) => mayFlag || !blocked.has(v.id))
      .map((v) => {
        const { agg, nearby } = byVendor.get(v.id)!;
        const contact = v.vendorContacts[0];
        const row = {
          vendorId: v.id,
          firm: v.firm,
          code: v.code,
          type: v.type,
          status: v.status,
          baseCity: v.baseLocation?.name ?? null,
          appUser: v.appStatus === 'ACTIVE',
          score: v.score === null ? null : Number(v.score),
          trips: agg.trips,
          sampleSize: agg.lines,
          lowSample: agg.lines < FINDER_LOW_SAMPLE,
          lastTripAt: agg.lastAt,
          quotes: agg.quotes,
          wins: agg.wins,
          winRatePct: pct(agg.wins, agg.quotes),
          blacklisted: blocked.has(v.id),
          nearby,
          viaRoute: nearby ? { id: agg.routeId, label: routeLabel.get(agg.routeId) ?? null } : null,
          // rate columns exist only for callers allowed to see vendor (buy) rates (US-M20-06)
          ...(showRates
            ? {
                lowestPaise: agg.lowest,
                lowestAt: agg.lowestAt,
                averagePaise: agg.lines ? Math.round(agg.rateSum / agg.lines) : null,
                lastPaise: agg.lastRate,
              }
            : {}),
          ...(showContact
            ? {
                // the number itself only comes from POST :vendorId/contact, which is audited
                // (US-M20-05.4); the list says whether there is one to reveal
                contact: {
                  phoneAvailable: !!contact?.mobile,
                  whatsapp: {
                    available: !!(contact?.whatsapp && !contact.waOptOutAt),
                    reason: !contact?.whatsapp
                      ? 'NO_NUMBER'
                      : contact.waOptOutAt
                        ? 'OPTED_OUT'
                        : null,
                  },
                },
              }
            : {}),
        };
        return row;
      });
    const ranked = rankRows(
      rows as never as (Parameters<typeof rankRows>[0][number] & { vendorId: string })[],
      sort,
    ).map((r, i) => ({
      rank: i + 1,
      ...r,
    }));
    const start = (q.page - 1) * q.pageSize;
    const slice = ranked.slice(start, start + q.pageSize);
    const ratings = await vendorRatings(
      this.prisma,
      slice.map((r) => r.vendorId),
    );
    const page = toPage(
      slice.map((r) => ({ ...r, rating: ratings.get(r.vendorId) ?? null })),
      ranked.length,
      q,
    );
    const benchmark = showRates
      ? await this.rates.benchmarkFor({ routeId: q.routeId, vehicleTypeId: q.vehicleTypeId })
      : undefined;
    return {
      ...page,
      period: { months, fromMonth, toMonth: addDays(toMonth, 0) },
      ratesVisible: showRates,
      contactVisible: showContact,
      empty: ranked.length === 0,
      // no history: the client offers a link to supply matching (M05)
      fallback:
        ranked.length === 0
          ? { type: 'MATCHING', routeId: q.routeId, vehicleTypeId: q.vehicleTypeId }
          : null,
      nearbyRoutes: near,
      benchmark,
    };
  }

  /** Logs a call / WhatsApp tap (US-M20-05.4: each contact action is audited) and returns the number to use. */
  async contact(user: AuthUser, vendorId: string, dto: FinderContactDto) {
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    const vendor = await this.prisma.vendor.findFirst({
      where: { id: vendorId, deletedAt: null },
      select: {
        id: true,
        firm: true,
        status: true,
        vendorContacts: {
          where: { isActive: true },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          take: 1,
          select: { mobile: true, whatsapp: true, waOptOutAt: true },
        },
      },
    });
    if (!vendor) throw new AppException('NOT_FOUND');
    const blocked = (await this.blacklist.vendorsBlocked([vendor.id])).has(vendor.id);
    if (blocked && dto.channel === 'WHATSAPP') throw new AppException('VENDOR_BLACKLISTED');
    const c = vendor.vendorContacts[0];
    if (dto.channel === 'WHATSAPP' && (!c?.whatsapp || c.waOptOutAt))
      throw new AppException('WA_NO_CONSENT');
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'VendorContact',
      entityId: vendor.id,
      reason: `vendor finder ${dto.channel.toLowerCase()}`,
      after: {
        channel: dto.channel,
        routeId: dto.routeId,
        vehicleTypeId: dto.vehicleTypeId,
        userId: user.id,
      },
    });
    return {
      vendorId: vendor.id,
      channel: dto.channel,
      phone: dto.channel === 'CALL' ? (c?.mobile ?? null) : null,
      whatsapp: dto.channel === 'WHATSAPP' ? (c?.whatsapp ?? null) : null,
      blacklisted: blocked,
    };
  }
}
