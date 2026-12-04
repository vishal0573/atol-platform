import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { addDays, istDay, resolvePeriod } from '../analytics/domain/period';
import { fragmentToSql } from '../analytics/scope-sql';
import { SettingsService } from '../config/settings.service';
import type {
  AnalysisQueryDto,
  ExceptionsQueryDto,
  SeasonalQueryDto,
  SummaryQueryDto,
} from './dto/rate-analysis.dto';
import { MonthAvg, findExceptions, seasonal } from './domain/stats';
import { assertImportBatchVisible } from '../imports/import-access';

type Row = Record<string, unknown>;
const RULE = { branch: 'branch_id' };
const num = (v: unknown): number => Number(v ?? 0);
const MAX_EXCEPTION_ROWS = 50_000;

/**
 * Seasonal, regional, broker and branch rate analysis and the exceptions list (M09, ATOL-605). Reads `rate_history`
 * (completed placements plus imported history, own fleet left out unless asked for) inside the caller's data scope.
 * The routes are gated by `rates.analysis` AND `rates.view`: every figure here is a vendor (buy) rate.
 */
@Injectable()
export class RateAnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly settings: SettingsService,
  ) {}

  private async where(
    user: AuthUser,
    q: AnalysisQueryDto,
    from: Date,
    to: Date,
  ): Promise<Prisma.Sql> {
    const parts: Prisma.Sql[] = [
      Prisma.sql`f.placed_at >= ${from} AND f.placed_at < ${to}`,
      fragmentToSql(await this.scope.fragment(user, RULE), 'f'),
    ];
    if (!q.includeInternal) parts.push(Prisma.sql`NOT f.is_internal`);
    if (q.routeId) parts.push(Prisma.sql`f.route_id = ${q.routeId}::uuid`);
    if (q.vehicleTypeId) parts.push(Prisma.sql`f.vehicle_type_id = ${q.vehicleTypeId}::uuid`);
    if (q.branchId) parts.push(Prisma.sql`f.branch_id = ${q.branchId}::uuid`);
    if (q.vendorId) parts.push(Prisma.sql`f.vendor_id = ${q.vendorId}::uuid`);
    return Prisma.join(parts, ' AND ');
  }

  /** Validated IST range; default the last 12 months. */
  private range(q: { from?: string; to?: string }) {
    const today = istDay(new Date());
    const { period, problems } = resolvePeriod({
      from: q.from ?? addDays(today, -364),
      to: q.to ?? today,
    });
    if (problems.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: problems.map((p) => ({ field: p.field, code: p.code })),
      });
    return period;
  }

  /** Monthly averages of a route (and vehicle type) and the same data grouped by calendar month across years. */
  async seasonal(user: AuthUser, q: SeasonalQueryDto) {
    const years = q.years ?? 2;
    const today = istDay(new Date());
    const fromDay = `${Number(today.slice(0, 4)) - years + 1}-01-01`;
    const from = new Date(`${fromDay}T00:00:00+05:30`);
    const to = new Date(Date.now() + 86_400_000);
    const where = await this.where(user, q, from, to);
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT to_char(f.placed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
        avg(f.rate_paise)::float8 AS avg, min(f.rate_paise)::bigint AS min, max(f.rate_paise)::bigint AS max,
        count(*)::int AS n
      FROM rate_history f WHERE ${where} GROUP BY 1 ORDER BY 1`;
    const months: MonthAvg[] = rows.map((r) => ({
      month: String(r['month']),
      avgPaise: num(r['avg']),
      n: num(r['n']),
    }));
    return {
      routeId: q.routeId ?? null,
      vehicleTypeId: q.vehicleTypeId ?? null,
      from: fromDay,
      months: rows.map((r) => ({
        month: String(r['month']),
        avgPaise: Math.round(num(r['avg'])),
        minPaise: num(r['min']),
        maxPaise: num(r['max']),
        n: num(r['n']),
      })),
      seasonal: seasonal(months),
    };
  }

  /** Average, spread and volume by region, zone, branch, broker or route over a period. */
  async summary(user: AuthUser, q: SummaryQueryDto) {
    const period = this.range(q);
    const where = await this.where(user, q, period.fromTs, period.toTs);
    const by = q.by;
    const expr: Record<string, string> = {
      region: 'b.region_id',
      zone: 'b.zone_id',
      branch: 'f.branch_id',
      broker: 'f.vendor_id',
      route: 'f.route_id',
    };
    const join =
      by === 'region' || by === 'zone'
        ? Prisma.sql`JOIN branches b ON b.id = f.branch_id`
        : Prisma.empty;
    const extra = by === 'broker' ? Prisma.sql`AND f.vendor_id IS NOT NULL` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(expr[by] as string)}::text AS key,
        count(*)::int AS n, avg(f.rate_paise)::float8 AS avg, min(f.rate_paise)::bigint AS min,
        max(f.rate_paise)::bigint AS max,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY f.rate_paise)::float8 AS median,
        COALESCE(stddev_samp(f.rate_paise), 0)::float8 AS std
      FROM rate_history f ${join} WHERE ${where} ${extra}
      GROUP BY 1 ORDER BY avg(f.rate_paise) ASC`;
    const keys = rows.map((r) => String(r['key']));
    const labels = new Map<string, string>();
    if (by === 'region')
      (
        await this.prisma.region.findMany({
          where: { id: { in: keys } },
          select: { id: true, name: true },
        })
      ).forEach((x) => labels.set(x.id, x.name));
    else if (by === 'zone')
      (
        await this.prisma.zone.findMany({
          where: { id: { in: keys } },
          select: { id: true, name: true },
        })
      ).forEach((x) => labels.set(x.id, x.name));
    else if (by === 'branch')
      (
        await this.prisma.branch.findMany({
          where: { id: { in: keys } },
          select: { id: true, name: true },
        })
      ).forEach((x) => labels.set(x.id, x.name));
    else if (by === 'broker')
      (
        await this.prisma.vendor.findMany({
          where: { id: { in: keys } },
          select: { id: true, firm: true },
        })
      ).forEach((x) => labels.set(x.id, x.firm));
    else
      (
        await this.prisma.route.findMany({
          where: { id: { in: keys } },
          select: {
            id: true,
            origin: { select: { name: true } },
            destination: { select: { name: true } },
          },
        })
      ).forEach((x) => labels.set(x.id, `${x.origin.name} - ${x.destination.name}`));
    return {
      by,
      period: { from: period.from, to: period.to },
      data: rows.map((r) => ({
        key: String(r['key']),
        label: labels.get(String(r['key'])) ?? null,
        n: num(r['n']),
        avgPaise: Math.round(num(r['avg'])),
        medianPaise: Math.round(num(r['median'])),
        minPaise: num(r['min']),
        maxPaise: num(r['max']),
        stdPaise: Math.round(num(r['std'])),
      })),
    };
  }

  /** Rates further than the configured number of standard deviations from the mean of their route and vehicle type. */
  async exceptions(user: AuthUser, q: ExceptionsQueryDto) {
    const period = this.range(q);
    const sigma = q.sigma ?? (await this.settings.get('rates.exceptionSigma'));
    const minSample = await this.settings.get('rates.exceptionMinSample');
    const where = await this.where(user, q, period.fromTs, period.toTs);
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT f.id::text AS id, f.route_id::text AS route_id, f.vehicle_type_id::text AS vehicle_type_id,
        f.vendor_id::text AS vendor_id, f.branch_id::text AS branch_id, f.placed_at, f.rate_paise::bigint AS rate,
        f.is_imported
      FROM rate_history f WHERE ${where} ORDER BY f.placed_at DESC LIMIT ${MAX_EXCEPTION_ROWS}`;
    const found = findExceptions(
      rows.map((r) => ({
        id: String(r['id']),
        group: `${r['route_id']}:${r['vehicle_type_id']}`,
        ratePaise: num(r['rate']),
        r,
      })),
      sigma,
      minSample,
    );
    const routeIds = [...new Set(found.map((f) => String(f.row.r['route_id'])))];
    const routes = new Map(
      (
        await this.prisma.route.findMany({
          where: { id: { in: routeIds } },
          select: {
            id: true,
            origin: { select: { name: true } },
            destination: { select: { name: true } },
          },
        })
      ).map((x) => [x.id, `${x.origin.name} - ${x.destination.name}`]),
    );
    const vts = new Map(
      (
        await this.prisma.vehicleType.findMany({
          where: { id: { in: [...new Set(found.map((f) => String(f.row.r['vehicle_type_id'])))] } },
          select: { id: true, name: true },
        })
      ).map((x) => [x.id, x.name]),
    );
    const vendorIds = [
      ...new Set(found.map((f) => f.row.r['vendor_id']).filter((x): x is string => !!x)),
    ];
    const vendors = new Map(
      (
        await this.prisma.vendor.findMany({
          where: { id: { in: vendorIds } },
          select: { id: true, firm: true },
        })
      ).map((x) => [x.id, x.firm]),
    );
    const page = q.pageSize;
    const start = (q.page - 1) * page;
    return {
      period: { from: period.from, to: period.to },
      sigma,
      minSample,
      rule: 'A rate is an exception when it is more than sigma sample standard deviations away from the mean of all rates on its route and vehicle type in the period',
      data: found.slice(start, start + page).map((f) => ({
        id: f.row.id,
        placedAt: f.row.r['placed_at'],
        route: { id: f.row.r['route_id'], label: routes.get(String(f.row.r['route_id'])) ?? null },
        vehicleType: {
          id: f.row.r['vehicle_type_id'],
          name: vts.get(String(f.row.r['vehicle_type_id'])) ?? null,
        },
        vendor: f.row.r['vendor_id']
          ? { id: f.row.r['vendor_id'], firm: vendors.get(String(f.row.r['vendor_id'])) ?? null }
          : null,
        branchId: f.row.r['branch_id'],
        imported: f.row.r['is_imported'] === true,
        ratedPaise: f.row.ratePaise,
        meanPaise: f.meanPaise,
        stdPaise: f.stdPaise,
        z: f.z,
        direction: f.direction,
        sample: f.sample,
      })),
      meta: {
        total: found.length,
        page: q.page,
        pageSize: page,
        totalPages: Math.max(1, Math.ceil(found.length / page)),
      },
    };
  }

  /** Unresolved rows of a historical import, read from the batch summary (route, vehicle type, branch and vendor). */
  async unresolved(batchId: string, user: AuthUser) {
    const batch = await this.prisma.importBatch.findFirst({
      where: { id: batchId, type: 'RATES' },
      select: {
        id: true,
        status: true,
        totalRows: true,
        errorRows: true,
        summary: true,
        uploadedById: true,
      },
    });
    if (!batch) throw new AppException('NOT_FOUND');
    await assertImportBatchVisible(this.prisma, user, batch.uploadedById);
    const s = (batch.summary ?? {}) as {
      errors?: { row: number; column?: string; code: string; params?: Record<string, unknown> }[];
      warnings?: { row: number; column?: string; code: string; params?: Record<string, unknown> }[];
    };
    const interesting = new Set([
      'ROUTE_NOT_FOUND',
      'LOCATION_NOT_FOUND',
      'LOCATION_AMBIGUOUS',
      'VEHICLE_TYPE_NOT_FOUND',
      'BRANCH_NOT_FOUND',
      'VENDOR_NOT_FOUND',
    ]);
    const rows = [
      ...(s.errors ?? []).map((e) => ({ ...e, blocking: true })),
      ...(s.warnings ?? []).map((e) => ({ ...e, blocking: false })),
    ]
      .filter((e) => interesting.has(e.code))
      .map((e) => ({
        row: e.row,
        column: e.column ?? null,
        code: e.code,
        value: (e.params?.['value'] ?? e.params?.['origin'] ?? null) as string | null,
        detail: e.params ?? {},
        blocking: e.blocking,
      }))
      .sort((a, b) => a.row - b.row);
    const grouped = new Map<string, { code: string; value: string | null; rows: number }>();
    for (const r of rows) {
      const k = `${r.code}|${r.value ?? ''}`;
      const g = grouped.get(k) ?? { code: r.code, value: r.value, rows: 0 };
      g.rows += 1;
      grouped.set(k, g);
    }
    return {
      batchId: batch.id,
      status: batch.status,
      totalRows: batch.totalRows,
      unresolvedRows: new Set(rows.map((r) => r.row)).size,
      grouped: [...grouped.values()].sort((a, b) => b.rows - a.rows),
      rows,
    };
  }
}
