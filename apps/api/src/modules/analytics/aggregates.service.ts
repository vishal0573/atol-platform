import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AGGREGATES, AggregateKey } from './analytics.constants';
import {
  EMPTY_ENQUIRY_COUNTS,
  EMPTY_PLACEMENT_COUNTS,
  EnquiryCounts,
  PlacementCounts,
} from './domain/kpi';
import { RefreshService } from './refresh.service';
import { fragmentToSql } from './scope-sql';

/** The aggregate rows carry plain `branch_id` / `owner_id` columns, so the scope rule is written in those names. */
const AGG_SCOPE_RULE = { branch: 'branch_id', owner: 'owner_id' };

export type GroupBy = 'none' | 'branch' | 'region' | 'zone' | 'employee' | 'month' | 'day' | 'type';

export interface AggFilter {
  /** IST days, inclusive. */
  from: string;
  to: string;
  branchIds?: string[];
  ownerIds?: string[];
  /** Enquiry types to count (default all). */
  types?: string[];
  groupBy?: GroupBy;
}

const GROUP_EXPR: Record<GroupBy, string | null> = {
  none: null,
  branch: 'f.branch_id::text',
  region: 'b.region_id::text',
  zone: 'b.zone_id::text',
  employee: 'f.owner_id::text',
  month: "to_char(f.day, 'YYYY-MM')",
  day: 'f.day::text',
  type: 'f.type',
};

type Row = Record<string, unknown>;
const n = (v: unknown): number => Number(v ?? 0);

/**
 * Reads the analytics aggregates (ATOL-520). Every query is `materialized view for the days before the last refresh`
 * UNION ALL `the grouped view for the days since`, so a figure is always current without the dashboard touching the raw
 * tables for history, and the data scope is applied in SQL from the same `ScopeService` rule as every other read.
 */
@Injectable()
export class AggregatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly refresh: RefreshService,
  ) {}

  private async scopeSql(user: AuthUser): Promise<Prisma.Sql> {
    return fragmentToSql(await this.scope.fragment(user, AGG_SCOPE_RULE), 'f');
  }

  private filterSql(f: AggFilter): Prisma.Sql[] {
    const parts: Prisma.Sql[] = [];
    if (f.branchIds) parts.push(Prisma.sql`f.branch_id = ANY(${f.branchIds}::uuid[])`);
    if (f.ownerIds) parts.push(Prisma.sql`f.owner_id = ANY(${f.ownerIds}::uuid[])`);
    return parts;
  }

  /** `source` rows (from the MV for old days, the view for the live days) with date and scope filters inside each branch. */
  private async source(
    key: AggregateKey,
    dateCol: 'day' | 'month',
    f: AggFilter,
    user: AuthUser,
    extra: Prisma.Sql[] = [],
  ): Promise<Prisma.Sql> {
    const liveFrom = await this.refresh.liveFrom(key);
    const scoped = await this.scopeSql(user);
    const lo = dateCol === 'month' ? `${f.from.slice(0, 7)}-01` : f.from;
    // months are labelled by their first day: the live part starts at the month of the last refresh
    const liveCut = dateCol === 'month' ? `${liveFrom.slice(0, 7)}-01` : liveFrom;
    const col = Prisma.raw(`f.${dateCol}`);
    const where = (cut: Prisma.Sql) =>
      Prisma.sql`${col} >= ${lo}::date AND ${col} <= ${f.to}::date AND ${cut} AND ${scoped}${
        extra.length || this.filterSql(f).length
          ? Prisma.sql` AND ${Prisma.join([...this.filterSql(f), ...extra], ' AND ')}`
          : Prisma.empty
      }`;
    const mv = Prisma.raw(`"${AGGREGATES[key].mv}"`);
    const view = Prisma.raw(`"${AGGREGATES[key].view}"`);
    return Prisma.sql`(
      SELECT f.* FROM ${mv} f WHERE ${where(Prisma.sql`${col} < ${liveCut}::date`)}
      UNION ALL
      SELECT f.* FROM ${view} f WHERE ${where(Prisma.sql`${col} >= ${liveCut}::date`)}
    )`;
  }

  private grouping(groupBy: GroupBy): {
    select: Prisma.Sql;
    join: Prisma.Sql;
    group: Prisma.Sql;
    order: Prisma.Sql;
  } {
    const expr = GROUP_EXPR[groupBy];
    if (!expr)
      return {
        select: Prisma.sql`NULL::text AS key`,
        join: Prisma.empty,
        group: Prisma.empty,
        order: Prisma.empty,
      };
    const join =
      groupBy === 'region' || groupBy === 'zone'
        ? Prisma.sql`JOIN "branches" b ON b.id = f.branch_id`
        : Prisma.empty;
    return {
      select: Prisma.sql`${Prisma.raw(expr)} AS key`,
      join,
      group: Prisma.sql`GROUP BY 1`,
      order: Prisma.sql`ORDER BY 1`,
    };
  }

  /** Enquiry funnel counts (US-M20-01); `key` is the group value (`null` for `none`). */
  async enquiryCounts(
    user: AuthUser,
    f: AggFilter,
  ): Promise<{ key: string | null; counts: EnquiryCounts }[]> {
    const extra = f.types ? [Prisma.sql`f.type = ANY(${f.types}::text[])`] : [];
    const src = await this.source('funnelEnquiry', 'day', f, user, extra);
    const g = this.grouping(f.groupBy ?? 'none');
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT ${g.select},
        sum(f.received)::int AS received, sum(f.good_rate)::int AS good_rate,
        sum(f.rate_sent_in_time)::int AS rate_sent_in_time, sum(f.rate_sent_late)::int AS rate_sent_late,
        sum(f.rate_not_updated)::int AS rate_not_updated, sum(f.converted)::int AS converted,
        sum(f.closed_won)::int AS closed_won, sum(f.closed_lost)::int AS closed_lost,
        sum(f.no_response)::int AS no_response, sum(f.cancelled)::int AS cancelled
      FROM ${src} f ${g.join} ${g.group} ${g.order}`;
    return rows.map((r) => ({
      key: (r['key'] as string | null) ?? null,
      counts: {
        received: n(r['received']),
        goodRate: n(r['good_rate']),
        rateSentInTime: n(r['rate_sent_in_time']),
        rateSentLate: n(r['rate_sent_late']),
        rateNotUpdated: n(r['rate_not_updated']),
        converted: n(r['converted']),
        closedWon: n(r['closed_won']),
        closedLost: n(r['closed_lost']),
        noResponse: n(r['no_response']),
        cancelled: n(r['cancelled']),
      },
    }));
  }

  async enquiryTotal(user: AuthUser, f: AggFilter): Promise<EnquiryCounts> {
    return (
      (await this.enquiryCounts(user, { ...f, groupBy: 'none' }))[0]?.counts ?? {
        ...EMPTY_ENQUIRY_COUNTS,
      }
    );
  }

  /** Placement funnel counts (US-M20-02). */
  async placementCounts(
    user: AuthUser,
    f: AggFilter,
  ): Promise<{ key: string | null; counts: PlacementCounts }[]> {
    const src = await this.source('funnelPlacement', 'day', f, user);
    const g = this.grouping(f.groupBy === 'type' ? 'none' : (f.groupBy ?? 'none'));
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT ${g.select},
        sum(f.requested)::int AS requested, sum(f.requested_vehicles)::int AS requested_vehicles,
        sum(f.placed)::int AS placed, sum(f.placed_vehicles)::int AS placed_vehicles,
        sum(f.placed_required)::int AS placed_required, sum(f.partial)::int AS partial,
        sum(f.partial_vehicles)::int AS partial_vehicles, sum(f.partial_required)::int AS partial_required,
        sum(f.failed)::int AS failed, sum(f.failed_vehicles)::int AS failed_vehicles,
        sum(f.cancelled)::int AS cancelled, sum(f.open)::int AS open
      FROM ${src} f ${g.join} ${g.group} ${g.order}`;
    return rows.map((r) => ({
      key: (r['key'] as string | null) ?? null,
      counts: {
        requested: n(r['requested']),
        requestedVehicles: n(r['requested_vehicles']),
        placed: n(r['placed']),
        placedVehicles: n(r['placed_vehicles']),
        placedRequired: n(r['placed_required']),
        partial: n(r['partial']),
        partialVehicles: n(r['partial_vehicles']),
        partialRequired: n(r['partial_required']),
        failed: n(r['failed']),
        failedVehicles: n(r['failed_vehicles']),
        cancelled: n(r['cancelled']),
        open: n(r['open']),
      },
    }));
  }

  async placementTotal(user: AuthUser, f: AggFilter): Promise<PlacementCounts> {
    return (
      (await this.placementCounts(user, { ...f, groupBy: 'none' }))[0]?.counts ?? {
        ...EMPTY_PLACEMENT_COUNTS,
      }
    );
  }

  /** Vehicles by source per month, branch or in total (US-M20-03); a source missing on a line shows as UNKNOWN. */
  async vehicleSource(
    user: AuthUser,
    f: AggFilter,
  ): Promise<{ key: string | null; source: string; lines: number }[]> {
    const src = await this.source('vehicleSource', 'month', f, user);
    const by = f.groupBy === 'branch' || f.groupBy === 'month' ? f.groupBy : 'none';
    const expr =
      by === 'branch'
        ? 'f.branch_id::text'
        : by === 'month'
          ? "to_char(f.month, 'YYYY-MM')"
          : 'NULL::text';
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(expr)} AS key, COALESCE(f.source, 'UNKNOWN') AS source, sum(f.lines)::int AS lines
      FROM ${src} f GROUP BY 1, 2 ORDER BY 1, 2`;
    return rows.map((r) => ({
      key: (r['key'] as string | null) ?? null,
      source: String(r['source']),
      lines: n(r['lines']),
    }));
  }

  /** Lost enquiries / failed placements by reason, client or month (lost-business analytics). */
  async losses(
    user: AuthUser,
    f: AggFilter & { kind: 'ENQUIRY_LOST' | 'PLACEMENT_FAILED'; by: 'reason' | 'client' | 'month' },
  ): Promise<{ key: string; count: number }[]> {
    const src = await this.source('loss', 'month', f, user, [Prisma.sql`f.kind = ${f.kind}`]);
    const expr =
      f.by === 'reason'
        ? 'f.reason_id::text'
        : f.by === 'client'
          ? 'f.client_id::text'
          : "to_char(f.month, 'YYYY-MM')";
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(expr)} AS key, sum(f.n)::int AS n FROM ${src} f GROUP BY 1 ORDER BY 2 DESC, 1`;
    return rows.map((r) => ({ key: String(r['key']), count: n(r['n']) }));
  }

  /**
   * Per vendor and route totals for the finder (US-M20-04) over whole IST months. Not scope-filtered by owner: vendor
   * history is shared market intelligence (doc 03 section 5); the optional branch filter is checked by the caller.
   */
  async vendorRoutes(f: {
    routeIds: string[];
    vehicleTypeId: string;
    fromMonth: string;
    toMonth: string;
    branchIds?: string[];
  }) {
    // months before the last refresh come from the materialized view; the rest is computed live from the base tables
    // with explicit time bounds. The plain view `v_vendor_route_monthly` is a FULL JOIN with COALESCE, so no predicate
    // reaches the base tables through it (D-LT-5: it aggregated every quote and rate row on each call).
    const liveFromMonth = `${(await this.refresh.liveFrom('vendorRoute')).slice(0, 7)}-01`;
    const liveStart = liveFromMonth > f.fromMonth ? liveFromMonth : f.fromMonth;
    const mvBranch = f.branchIds
      ? Prisma.sql`AND f.branch_id = ANY(${f.branchIds}::uuid[])`
      : Prisma.empty;
    const rhBranch = f.branchIds
      ? Prisma.sql`AND rh.branch_id = ANY(${f.branchIds}::uuid[])`
      : Prisma.empty;
    const qBranch = f.branchIds
      ? Prisma.sql`AND COALESCE(en.branch_id, p.branch_id) = ANY(${f.branchIds}::uuid[])`
      : Prisma.empty;
    // IST month boundaries as timestamps: inline expressions (not a CTE) so the planner sees the range and uses the
    // received_at / placed_at indexes
    const liveFromTs = Prisma.sql`(${liveStart}::date::timestamp AT TIME ZONE 'Asia/Kolkata')`;
    const liveToTs = Prisma.sql`((${f.toMonth}::date + interval '1 month')::timestamp AT TIME ZONE 'Asia/Kolkata')`;
    const mv = Prisma.raw(`"${AGGREGATES.vendorRoute.mv}"`);
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT g.vendor_id::text AS vendor_id, g.route_id::text AS route_id,
        sum(g.lines)::int AS lines, sum(g.trips)::int AS trips, sum(g.rate_sum_paise)::bigint AS rate_sum,
        min(g.min_rate_paise)::bigint AS lowest,
        (array_agg(g.min_rate_at ORDER BY g.min_rate_paise ASC NULLS LAST, g.min_rate_at DESC))[1] AS lowest_at,
        max(g.last_at) AS last_at,
        (array_agg(g.last_rate_paise ORDER BY g.last_at DESC NULLS LAST))[1]::bigint AS last_rate,
        sum(g.quotes)::int AS quotes, sum(g.wins)::int AS wins
      FROM (
        SELECT f.vendor_id, f.route_id, f.lines, f.trips, f.rate_sum_paise, f.min_rate_paise, f.min_rate_at,
               f.last_at, f.last_rate_paise, f.quotes, f.wins
        FROM ${mv} f
        WHERE f.route_id = ANY(${f.routeIds}::uuid[]) AND f.vehicle_type_id = ${f.vehicleTypeId}::uuid
          AND f.month >= ${f.fromMonth}::date AND f.month <= ${f.toMonth}::date
          AND f.month < ${liveFromMonth}::date ${mvBranch}
        UNION ALL
        -- live rate history (same basis as v_vendor_rate_monthly: placed lines, vendor known, own fleet excluded)
        SELECT rh.vendor_id, rh.route_id, count(*)::int, sum(rh.qty)::int, sum(rh.rate_paise)::bigint,
               min(rh.rate_paise)::bigint,
               (array_agg(rh.placed_at ORDER BY rh.rate_paise ASC, rh.placed_at DESC))[1],
               max(rh.placed_at),
               (array_agg(rh.rate_paise ORDER BY rh.placed_at DESC, rh.id))[1]::bigint, 0, 0
        FROM rate_history rh
        WHERE rh.vendor_id IS NOT NULL AND NOT rh.is_internal
          AND rh.route_id = ANY(${f.routeIds}::uuid[]) AND rh.vehicle_type_id = ${f.vehicleTypeId}::uuid
          AND rh.placed_at >= ${liveFromTs} AND rh.placed_at < ${liveToTs} ${rhBranch}
        GROUP BY rh.vendor_id, rh.route_id
        UNION ALL
        -- live quotes (same basis as v_vendor_quote_monthly: not withdrawn, route / vehicle type / branch resolved)
        SELECT k.vendor_id, k.route_id, 0, 0, 0, NULL::bigint, NULL::timestamptz, NULL::timestamptz, NULL::bigint,
               count(*)::int, count(*) FILTER (WHERE k.status = 'SELECTED')::int
        FROM (
          SELECT q.vendor_id, q.status,
                 COALESCE(el.route_id, p.route_id) AS route_id,
                 COALESCE(q.vehicle_type_id, el.vehicle_type_id, p.vehicle_type_id) AS vehicle_type_id,
                 COALESCE(en.branch_id, p.branch_id) AS branch_id
          FROM quotes q
          LEFT JOIN enquiry_lines el ON el.id = q.enquiry_line_id
          LEFT JOIN placements p ON p.id = q.placement_id
          LEFT JOIN enquiries en ON en.id = q.enquiry_id
          WHERE q.status <> 'WITHDRAWN' AND q.received_at >= ${liveFromTs} AND q.received_at < ${liveToTs} ${qBranch}
        ) k
        WHERE k.route_id = ANY(${f.routeIds}::uuid[]) AND k.vehicle_type_id = ${f.vehicleTypeId}::uuid
          AND k.branch_id IS NOT NULL
        GROUP BY k.vendor_id, k.route_id
      ) g
      GROUP BY g.vendor_id, g.route_id`;
    return rows.map((r) => ({
      vendorId: String(r['vendor_id']),
      routeId: String(r['route_id']),
      lines: n(r['lines']),
      trips: n(r['trips']),
      rateSum: n(r['rate_sum']),
      lowest: r['lowest'] === null ? null : n(r['lowest']),
      lowestAt: (r['lowest_at'] as Date | null) ?? null,
      lastAt: (r['last_at'] as Date | null) ?? null,
      lastRate: r['last_rate'] === null ? null : n(r['last_rate']),
      quotes: n(r['quotes']),
      wins: n(r['wins']),
    }));
  }
}
