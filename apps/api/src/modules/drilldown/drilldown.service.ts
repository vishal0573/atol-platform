import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { addYears, format, parseISO } from 'date-fns';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AggFilter, AggregatesService, GroupBy } from '../analytics/aggregates.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { RefreshService } from '../analytics/refresh.service';
import {
  EMPTY_ENQUIRY_COUNTS,
  EMPTY_PLACEMENT_COUNTS,
  EnquiryCounts,
  PlacementCounts,
  enquiryRates,
  placementSuccess,
} from '../analytics/domain/kpi';
import { Period, addDays, istDay, resolvePeriod } from '../analytics/domain/period';
import { fragmentToSql } from '../analytics/scope-sql';
import { delta } from '../rate-analysis/domain/stats';
import type { DrillQueryDto, HeatmapQueryDto } from './dto/drilldown.dto';

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v ?? 0);

/** Month labels (`YYYY-MM`) from `from` to `to`, both included. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4));
  const em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** The comparison period: the same length right before, the same days a year earlier, or a custom range. */
export function comparisonPeriod(
  period: Pick<Period, 'from' | 'to' | 'days'>,
  mode: 'previous' | 'yearAgo' | 'custom',
  custom?: { from?: string; to?: string },
): { from: string; to: string } | { problem: string } {
  if (mode === 'previous')
    return { from: addDays(period.from, -period.days), to: addDays(period.from, -1) };
  if (mode === 'yearAgo')
    return {
      from: format(addYears(parseISO(period.from), -1), 'yyyy-MM-dd'),
      to: format(addYears(parseISO(period.to), -1), 'yyyy-MM-dd'),
    };
  if (!custom?.from || !custom.to) return { problem: 'REQUIRED' };
  return { from: custom.from, to: custom.to };
}

interface Figures {
  enquiries: EnquiryCounts & { conversionPct: number | null };
  placements: PlacementCounts & { successPct: number | null };
}

const figures = (e: EnquiryCounts, p: PlacementCounts): Figures => ({
  enquiries: { ...e, conversionPct: enquiryRates(e).conversionPct },
  placements: { ...p, successPct: placementSuccess(p, 'placements').ratePct },
});

/**
 * Drill-down company, zone, branch, executive with period comparison, and route x month heatmaps (M20, ATOL-609 /
 * 610). Counts come from the analytics aggregates (the same source as the funnels), so a parent's figure equals the sum
 * of its children; the response carries the reconciliation it checked. All reads apply the viewer's data scope.
 */
@Injectable()
export class DrilldownService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aggs: AggregatesService,
    private readonly analytics: AnalyticsService,
    private readonly scope: ScopeService,
    private readonly refresh: RefreshService,
  ) {}

  private periodOf(from?: string, to?: string, preset?: DrillQueryDto['period']): Period {
    return this.analytics.period({ period: preset, from, to });
  }

  private async side(
    user: AuthUser,
    period: Period,
    groupBy: GroupBy,
    branchIds: string[] | undefined,
    ownerIds: string[] | undefined,
  ) {
    const base: AggFilter = { from: period.from, to: period.to, branchIds, ownerIds };
    const [eRows, pRows, eTotal, pTotal] = await Promise.all([
      this.aggs.enquiryCounts(user, { ...base, groupBy }),
      this.aggs.placementCounts(user, { ...base, groupBy }),
      this.aggs.enquiryTotal(user, base),
      this.aggs.placementTotal(user, base),
    ]);
    const keys = new Map<string | null, { e: EnquiryCounts; p: PlacementCounts }>();
    for (const r of eRows)
      keys.set(r.key, { e: r.counts, p: keys.get(r.key)?.p ?? { ...EMPTY_PLACEMENT_COUNTS } });
    for (const r of pRows)
      keys.set(r.key, { e: keys.get(r.key)?.e ?? { ...EMPTY_ENQUIRY_COUNTS }, p: r.counts });
    return { keys, eTotal, pTotal };
  }

  async drill(user: AuthUser, q: DrillQueryDto) {
    const level = q.level ?? 'zone';
    const period = this.periodOf(q.from, q.to, q.period);
    let groupBy: GroupBy;
    let branchIds: string[] | undefined;
    const ownerIds: string[] | undefined = undefined;
    let parent: { level: string; id: string | null; label: string | null } = {
      level: 'company',
      id: null,
      label: null,
    };
    if (level === 'zone') {
      groupBy = 'zone';
    } else if (level === 'branch') {
      groupBy = 'branch';
      if (q.zoneId) {
        branchIds = await this.analytics.branchFilter({ zoneId: q.zoneId });
        parent = {
          level: 'zone',
          id: q.zoneId,
          label:
            (await this.prisma.zone.findUnique({ where: { id: q.zoneId }, select: { name: true } }))
              ?.name ?? null,
        };
      }
    } else {
      groupBy = 'employee';
      if (!q.branchId)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'branchId', code: 'REQUIRED' }],
        });
      branchIds = [q.branchId];
      parent = {
        level: 'branch',
        id: q.branchId,
        label:
          (
            await this.prisma.branch.findUnique({
              where: { id: q.branchId },
              select: { name: true },
            })
          )?.name ?? null,
      };
    }
    const now = await this.side(user, period, groupBy, branchIds, ownerIds);

    let compare: { from: string; to: string; mode: string } | undefined;
    let before: Awaited<ReturnType<DrilldownService['side']>> | undefined;
    if (q.compare && q.compare !== 'none') {
      const c = comparisonPeriod(period, q.compare, { from: q.compareFrom, to: q.compareTo });
      if ('problem' in c)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'compareFrom', code: c.problem }],
        });
      const { period: cp, problems } = resolvePeriod({ from: c.from, to: c.to });
      if (problems.length)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: problems.map((p) => ({
            field: p.field === 'from' ? 'compareFrom' : 'compareTo',
            code: p.code,
          })),
        });
      compare = { from: cp.from, to: cp.to, mode: q.compare };
      before = await this.side(user, cp, groupBy, branchIds, ownerIds);
    }

    const keys = new Set<string | null>([...now.keys.keys(), ...(before?.keys.keys() ?? [])]);
    const labels = await this.analytics.labels(groupBy, [...keys]);
    // a branch drill under a zone, an executive drill under a branch: next level to open
    const next = level === 'zone' ? 'branch' : level === 'branch' ? 'executive' : null;
    const rows = [...keys]
      .filter((k) => k !== null)
      .map((k) => {
        const cur = now.keys.get(k) ?? {
          e: { ...EMPTY_ENQUIRY_COUNTS },
          p: { ...EMPTY_PLACEMENT_COUNTS },
        };
        const prev = before?.keys.get(k);
        const f = figures(cur.e, cur.p);
        const pf = prev ? figures(prev.e, prev.p) : undefined;
        return {
          key: k as string,
          label: labels.get(k as string) ?? (k as string),
          ...f,
          ...(pf
            ? {
                comparison: {
                  ...pf,
                  delta: {
                    enquiriesReceived: delta(f.enquiries.received, pf.enquiries.received),
                    conversionPct: delta(f.enquiries.conversionPct, pf.enquiries.conversionPct),
                    placementsRequested: delta(f.placements.requested, pf.placements.requested),
                    placementsPlaced: delta(f.placements.placed, pf.placements.placed),
                    successPct: delta(f.placements.successPct, pf.placements.successPct),
                  },
                },
              }
            : before
              ? {
                  comparison: {
                    ...figures({ ...EMPTY_ENQUIRY_COUNTS }, { ...EMPTY_PLACEMENT_COUNTS }),
                    delta: {
                      enquiriesReceived: delta(f.enquiries.received, 0),
                      conversionPct: delta(f.enquiries.conversionPct, null),
                      placementsRequested: delta(f.placements.requested, 0),
                      placementsPlaced: delta(f.placements.placed, 0),
                      successPct: delta(f.placements.successPct, null),
                    },
                  },
                }
              : {}),
          drill: next
            ? {
                level: next,
                params: level === 'zone' ? { zoneId: k } : { branchId: k },
              }
            : { register: 'enquiries', params: { ownerId: k, from: period.from, to: period.to } },
        };
      })
      .sort(
        (a, b) => b.enquiries.received - a.enquiries.received || a.label.localeCompare(b.label),
      );

    const sum = (pick: (r: (typeof rows)[number]) => number) =>
      rows.reduce((a, r) => a + pick(r), 0);
    const totalFigures = figures(now.eTotal, now.pTotal);
    const reconciliation = {
      enquiriesReceived: {
        total: now.eTotal.received,
        children: sum((r) => r.enquiries.received),
      },
      enquiriesConverted: {
        total: now.eTotal.converted,
        children: sum((r) => r.enquiries.converted),
      },
      placementsRequested: {
        total: now.pTotal.requested,
        children: sum((r) => r.placements.requested),
      },
      placementsPlaced: { total: now.pTotal.placed, children: sum((r) => r.placements.placed) },
      placementsFailed: { total: now.pTotal.failed, children: sum((r) => r.placements.failed) },
    };
    return {
      level,
      parent,
      period: { preset: period.preset, from: period.from, to: period.to },
      ...(compare ? { compare } : {}),
      total: {
        ...totalFigures,
        ...(before
          ? {
              comparison: {
                ...figures(before.eTotal, before.pTotal),
                delta: {
                  enquiriesReceived: delta(totalFigures.enquiries.received, before.eTotal.received),
                  conversionPct: delta(
                    totalFigures.enquiries.conversionPct,
                    enquiryRates(before.eTotal).conversionPct,
                  ),
                  placementsRequested: delta(
                    totalFigures.placements.requested,
                    before.pTotal.requested,
                  ),
                  placementsPlaced: delta(totalFigures.placements.placed, before.pTotal.placed),
                  successPct: delta(
                    totalFigures.placements.successPct,
                    placementSuccess(before.pTotal, 'placements').ratePct,
                  ),
                },
              },
            }
          : {}),
      },
      rows,
      reconciliation: {
        ...Object.fromEntries(
          Object.entries(reconciliation).map(([k, v]) => [k, { ...v, ok: v.total === v.children }]),
        ),
        ok: Object.values(reconciliation).every((v) => v.total === v.children),
      },
      freshness: await this.refresh.freshness(),
    };
  }

  // ------------------------------------------------------------------ heatmap (ATOL-610)

  /**
   * Route x month matrix over up to 24 months for the busiest routes. `kind=volume` counts completed lines,
   * `kind=rate` averages the vendor rate of one vehicle type (needs `rates.view`). `data` holds `[monthIndex,
   * routeIndex, value]` triples, the shape ECharts heatmaps take.
   */
  async heatmap(user: AuthUser, q: HeatmapQueryDto) {
    const kind = q.kind ?? 'volume';
    if (kind === 'rate') {
      if (!user.permissions.has('rates.view')) throw new AppException('FORBIDDEN');
      if (!q.vehicleTypeId)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'vehicleTypeId', code: 'REQUIRED' }],
        });
    }
    const months = q.months ?? 24;
    const topRoutes = q.routes ?? 30;
    const today = istDay(new Date());
    const labelsM = monthRange(
      (() => {
        let y = Number(today.slice(0, 4));
        let m = Number(today.slice(5, 7)) - (months - 1);
        while (m < 1) {
          m += 12;
          y -= 1;
        }
        return `${y}-${String(m).padStart(2, '0')}`;
      })(),
      today.slice(0, 7),
    );
    const from = new Date(`${labelsM[0]}-01T00:00:00+05:30`);
    const where: Prisma.Sql[] = [
      Prisma.sql`f.placed_at >= ${from}`,
      Prisma.sql`NOT f.is_internal`,
      fragmentToSql(await this.scope.fragment(user, { branch: 'branch_id' }), 'f'),
    ];
    if (q.vehicleTypeId) where.push(Prisma.sql`f.vehicle_type_id = ${q.vehicleTypeId}::uuid`);
    if (q.branchId) where.push(Prisma.sql`f.branch_id = ${q.branchId}::uuid`);
    const w = Prisma.join(where, ' AND ');
    const rows = await this.prisma.$queryRaw<Row[]>`
      WITH top AS (
        SELECT f.route_id FROM rate_history f WHERE ${w} GROUP BY 1 ORDER BY count(*) DESC, f.route_id LIMIT ${topRoutes}
      )
      SELECT f.route_id::text AS route_id, to_char(f.placed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
        count(*)::int AS n, avg(f.rate_paise)::float8 AS avg
      FROM rate_history f WHERE ${w} AND f.route_id IN (SELECT route_id FROM top)
      GROUP BY 1, 2`;
    const routeIds = [...new Set(rows.map((r) => String(r['route_id'])))];
    const names = new Map(
      (
        await this.prisma.route.findMany({
          where: { id: { in: routeIds } },
          select: {
            id: true,
            origin: { select: { name: true } },
            destination: { select: { name: true } },
          },
        })
      ).map((r) => [r.id, `${r.origin.name} - ${r.destination.name}`]),
    );
    const totals = new Map<string, number>();
    for (const r of rows)
      totals.set(String(r['route_id']), (totals.get(String(r['route_id'])) ?? 0) + num(r['n']));
    const routes = routeIds
      .sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0) || a.localeCompare(b))
      .map((id) => ({ id, label: names.get(id) ?? id, lines: totals.get(id) ?? 0 }));
    const monthIdx = new Map(labelsM.map((m, i) => [m, i]));
    const routeIdx = new Map(routes.map((r, i) => [r.id, i]));
    const data: [number, number, number][] = [];
    const cells: { route: string; month: string; value: number; n: number }[] = [];
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const r of rows) {
      const mi = monthIdx.get(String(r['month']));
      const ri = routeIdx.get(String(r['route_id']));
      if (mi === undefined || ri === undefined) continue;
      const value = kind === 'rate' ? Math.round(num(r['avg'])) : num(r['n']);
      data.push([mi, ri, value]);
      cells.push({
        route: String(r['route_id']),
        month: String(r['month']),
        value,
        n: num(r['n']),
      });
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    return {
      kind,
      unit: kind === 'rate' ? 'paise' : 'lines',
      months: labelsM,
      routes,
      data,
      cells,
      min: data.length ? min : null,
      max: data.length ? max : null,
    };
  }
}
