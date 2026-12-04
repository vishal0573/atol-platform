import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { ScopeService } from '../../common/scope';
import { AnalyticsService } from '../analytics/analytics.service';
import { addDays, istDay, monthStart } from '../analytics/domain/period';
import { branchHeat, pct } from '../analytics/domain/kpi';
import { fragmentToSql } from '../analytics/scope-sql';
import type { PeriodQueryDto } from '../analytics/dto/period.dto';
import { RatesService } from '../rates/rates.service';
import { RegistersService } from '../registers/registers.service';
import { CostService } from '../whatsapp/cost.service';
import type { Env } from '../../config/env.schema';
import { DASHBOARD_CACHE_TTL_SEC, dashboardCacheKey } from './dashboard-cache';

export const DASHBOARD_KINDS = [
  'md',
  'cmo',
  'cfo',
  'marketing',
  'branch',
  'ops',
  'zonal',
  'management-app',
] as const;
export type DashboardKind = (typeof DASHBOARD_KINDS)[number];

export type DashboardBody = Awaited<ReturnType<DashboardsService['compute']>>;

/** Default dashboard of a role (the first matching code wins; most senior first). */
const ROLE_KIND: [string, DashboardKind][] = [
  ['MD', 'md'],
  ['DIRECTOR', 'md'],
  ['CMO', 'cmo'],
  ['CFO', 'cfo'],
  ['VP', 'zonal'],
  ['GM', 'zonal'],
  ['ZONAL_HEAD', 'zonal'],
  ['RM', 'zonal'],
  ['BRANCH_MANAGER', 'branch'],
  ['MKT_EXEC', 'marketing'],
  ['OPS_EXEC', 'ops'],
  ['FIN_EXEC', 'cfo'],
  ['ADMIN', 'md'],
];

export const defaultKind = (roles: readonly string[]): DashboardKind =>
  ROLE_KIND.find(([r]) => roles.includes(r))?.[1] ?? 'ops';

export interface Drill {
  register?: string;
  path?: string;
  params: Record<string, string | number | boolean>;
}

export interface Tile {
  id: string;
  value: number | null;
  unit: 'count' | 'paise' | 'pct';
  status?: 'RED' | 'AMBER' | 'GREEN';
  target?: { targetPct: number | null; status: string; gapPct: number | null };
  drill?: Drill;
}

interface Block {
  tiles?: Tile[];
  sections?: Record<string, unknown>;
  red?: RedItem[];
}

export interface RedItem {
  id: string;
  count: number;
  oldestAt: Date | null;
  drill: Drill;
  items: {
    id: string;
    number: string | null;
    branch: string | null;
    owner: string | null;
    since: Date | null;
    /** Task items only: what the task is (TaskType) and which record it belongs to. */
    taskType?: string;
    entity?: 'ENQUIRY' | 'PLACEMENT' | 'EMAIL' | null;
  }[];
}

/** Which kind of record a task belongs to (for a readable reference when it has no enquiry or placement number). */
export function taskEntity(t: {
  enquiry: { number: string } | null;
  placement: { number: string } | null;
  emailThreadId: string | null;
}): 'ENQUIRY' | 'PLACEMENT' | 'EMAIL' | null {
  return t.enquiry ? 'ENQUIRY' : t.placement ? 'PLACEMENT' : t.emailThreadId ? 'EMAIL' : null;
}

const ACTIVE_ENQUIRY = [
  'POSTED',
  'QUOTING',
  'PAUSED',
  'UNDER_EVALUATION',
  'RATE_SENT_TO_CLIENT',
  'RATE_NOT_UPDATED',
] as const;
const ACTIVE_PLACEMENT = [
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
] as const;
const OPEN_TASK = ['OPEN', 'ACKNOWLEDGED', 'PAUSED'] as const;
const TOP = 5;

interface Ctx {
  user: AuthUser;
  kind: DashboardKind;
  q: PeriodQueryDto & { branchId?: string };
  period: { preset: string; from: string; to: string };
  now: Date;
}

/**
 * Role dashboards (M13 US-M13-01..06, ATOL-515). A dashboard is a list of blocks; each block checks the permission or
 * field group its figures need and is simply absent when the caller lacks it ("removed, not shown with zeros", doc 03
 * section 5). Counts come from the funnel aggregates or from the same `where` the registers use, so a tile and the
 * list behind it agree. Everything is scope-filtered on the server.
 */
@Injectable()
export class DashboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly analytics: AnalyticsService,
    private readonly registers: RegistersService,
    private readonly rates: RatesService,
    private readonly cost: CostService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private readonly logger = new Logger(DashboardsService.name);
  /** Requests for the same key that arrive while one is computing share that computation (no stampede on a cold key). */
  private readonly inflight = new Map<string, Promise<unknown>>();

  private can = (u: AuthUser, p: string) => u.permissions.has(p);

  /** Branch-by-branch comparison needs the other-branch performance group, or a scope that is below company level. */
  private canBreakdown = (u: AuthUser) =>
    u.fieldGroups.has('other_branch_perf') || !u.scope.company;

  /**
   * Cached per user for 45 s (ATOL-702). The key carries the user id and a fingerprint of the data scope, permissions
   * and field groups (`dashboardCacheKey`), so a body is never shared between callers who see different data. Off under
   * NODE_ENV=test so e2e suites read their own writes; a Redis failure falls through to the live computation.
   */
  async get(
    user: AuthUser,
    kind: DashboardKind | undefined,
    q: PeriodQueryDto & { branchId?: string },
  ): Promise<DashboardBody> {
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    const resolved = kind ?? defaultKind(user.roles);
    if (this.config.get('NODE_ENV', { infer: true }) === 'test')
      return this.compute(user, resolved, q);
    const key = dashboardCacheKey(user, resolved, { ...q });
    const hit = await this.redis.cache.get(key).catch(() => null);
    if (hit) {
      try {
        return JSON.parse(hit) as DashboardBody;
      } catch {
        /* corrupt entry: recompute and overwrite */
      }
    }
    const running = this.inflight.get(key) as Promise<DashboardBody> | undefined;
    if (running) return running;
    const run = this.compute(user, resolved, q)
      .then(async (body) => {
        await this.redis.cache
          .set(key, JSON.stringify(body), 'EX', DASHBOARD_CACHE_TTL_SEC)
          .catch((e: unknown) => this.logger.warn(`dashboard cache write failed: ${String(e)}`));
        return body;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, run);
    return run;
  }

  /** The uncached computation (public for the unit spec; callers use `get`). */
  async compute(
    user: AuthUser,
    resolved: DashboardKind,
    q: PeriodQueryDto & { branchId?: string },
  ) {
    const period = this.analytics.period(q);
    const ctx: Ctx = {
      user,
      kind: resolved,
      q,
      period: { preset: period.preset, from: period.from, to: period.to },
      now: new Date(),
    };
    const blocks = await Promise.all(this.plan(ctx).map((b) => b.catch(this.fail)));
    const tiles: Tile[] = [];
    const sections: Record<string, unknown> = {};
    const red: RedItem[] = [];
    for (const b of blocks) {
      tiles.push(...(b.tiles ?? []));
      Object.assign(sections, b.sections ?? {});
      red.push(...(b.red ?? []));
    }
    const limit = resolved === 'management-app' ? 3 : TOP;
    return {
      kind: resolved,
      generatedAt: ctx.now,
      period: ctx.period,
      scope: {
        level: user.scope.scope,
        company: user.scope.company,
        branches: user.scope.branchIds.length,
      },
      tiles,
      sections,
      redItems: red
        .map((r) => ({ ...r, items: r.items.slice(0, limit) }))
        .filter((r) => r.count > 0),
      // widgets left out because the role lacks the permission or field group are not listed: they do not exist for it
      notes: resolved === 'cfo' ? ['OUTSTANDING_NOT_AVAILABLE'] : [],
    };
  }

  /** A failed block never takes the whole dashboard down; the rest still renders. */
  private fail = (): Block => ({});

  private plan(c: Ctx): Promise<Block>[] {
    const u = c.user;
    const funnels = this.can(u, 'analytics.funnels');
    // lazy per kind: building every kind's blocks up front ran all of them (about 7x the queries) and left the unused
    // ones as unhandled rejections on a database error (found by the ATOL-639 load test)
    const blocks: Record<DashboardKind, () => Promise<Block>[]> = {
      md: () => [
        this.liveRequirements(c),
        funnels ? this.funnelBlock(c, true) : none(),
        funnels ? this.leagueBlock(c) : none(),
        funnels ? this.vehicleShareBlock(c) : none(),
        this.rateVarianceBlock(c),
        this.costBlock(c),
        this.marginBlock(c, false),
        this.redBlock(c, [
          'escalations_l2',
          'rate_not_updated',
          'overdue_placements',
          'overdue_tasks',
        ]),
      ],
      'management-app': () => [
        funnels ? this.funnelBlock(c, true) : none(),
        this.liveRequirements(c),
        this.redBlock(c, ['escalations_l2', 'rate_not_updated', 'overdue_placements']),
      ],
      cmo: () => [
        funnels ? this.funnelBlock(c, false) : none(),
        this.wonLostBlock(c),
        this.lostReasonsBlock(c),
        this.topClientsBlock(c),
        this.marginBlock(c, false),
        this.redBlock(c, ['rate_not_updated', 'escalations_l2']),
      ],
      cfo: () => [
        this.marginBlock(c, true),
        this.rateTrendBlock(c),
        this.volumeBlock(c),
        this.costBlock(c),
      ],
      marketing: () => [
        this.myEnquiriesBlock(c),
        funnels ? this.funnelBlock(c, false) : none(),
        this.redBlock(c, ['rate_not_updated'], true),
      ],
      branch: () => [
        this.branchWorkBlock(c),
        funnels ? this.funnelBlock(c, true) : none(),
        this.ownFleetBlock(c),
        this.escalationsToMeBlock(c),
        this.redBlock(c, [
          'escalations_l2',
          'rate_not_updated',
          'overdue_placements',
          'overdue_tasks',
        ]),
      ],
      ops: () => [
        this.myTasksBlock(c),
        this.ownFleetBlock(c, true),
        this.pendingConfirmationsBlock(c),
      ],
      zonal: () => [
        this.areaBlock(c),
        funnels ? this.funnelBlock(c, true) : none(),
        this.redBlock(c, [
          'escalations_l2',
          'rate_not_updated',
          'overdue_placements',
          'overdue_tasks',
        ]),
      ],
    };
    return blocks[c.kind]();
  }

  // ------------------------------------------------------------------ helpers

  private periodQ(c: Ctx) {
    return { from: c.period.from, to: c.period.to, branchId: c.q.branchId };
  }

  private async enquiryWhere(c: Ctx, f: Record<string, unknown>) {
    return (await this.registers.whereFor('enquiries', f, c.user)) as Prisma.EnquiryWhereInput;
  }

  private async placementWhere(c: Ctx, f: Record<string, unknown>) {
    return (await this.registers.whereFor('placements', f, c.user)) as Prisma.PlacementWhereInput;
  }

  private ownOnly(c: Ctx): Record<string, unknown> {
    return c.user.employeeId ? { ownerId: c.user.employeeId } : {};
  }

  // ------------------------------------------------------------------ blocks

  /** Live requirements by status (current state, not period bound). */
  private async liveRequirements(c: Ctx): Promise<Block> {
    const u = c.user;
    const out: Record<string, Record<string, number>> = {};
    const tiles: Tile[] = [];
    if (this.can(u, 'enquiries.view')) {
      const where = await this.enquiryWhere(c, { branchId: c.q.branchId });
      const g = await this.prisma.enquiry.groupBy({
        by: ['status'],
        where: { AND: [where, { status: { in: [...ACTIVE_ENQUIRY] } }] },
        _count: { _all: true },
      });
      out['enquiries'] = Object.fromEntries(g.map((r) => [r.status, r._count._all]));
      const total = g.reduce((s, r) => s + r._count._all, 0);
      tiles.push({
        id: 'open_enquiries',
        value: total,
        unit: 'count',
        drill: { register: 'enquiries', params: { status: ACTIVE_ENQUIRY.join(',') } },
      });
    }
    if (this.can(u, 'placements.view')) {
      const where = await this.placementWhere(c, { branchId: c.q.branchId });
      const g = await this.prisma.placement.groupBy({
        by: ['status'],
        where: { AND: [where, { status: { in: [...ACTIVE_PLACEMENT] } }] },
        _count: { _all: true },
      });
      out['placements'] = Object.fromEntries(g.map((r) => [r.status, r._count._all]));
      const total = g.reduce((s, r) => s + r._count._all, 0);
      tiles.push({
        id: 'open_placements',
        value: total,
        unit: 'count',
        drill: { register: 'placements', params: { status: ACTIVE_PLACEMENT.join(',') } },
      });
    }
    return { tiles, sections: { liveRequirements: out } };
  }

  private async funnelBlock(c: Ctx, withPlacements: boolean): Promise<Block> {
    const q = this.periodQ(c);
    const [e, p] = await Promise.all([
      this.analytics.enquiryFunnel(c.user, { ...q, period: c.q.period }),
      withPlacements
        ? this.analytics.placementFunnel(c.user, { ...q, period: c.q.period })
        : Promise.resolve(null),
    ]);
    const tiles: Tile[] = [
      {
        id: 'enquiries_received',
        value: e.total.counts.received,
        unit: 'count',
        drill: { register: 'enquiries', params: { ...e.total.stages[0]!.drill.params } },
      },
      {
        id: 'enquiry_conversion',
        value: e.total.rates.conversionPct,
        unit: 'pct',
        target: e.total.targets['conversion'],
        status:
          e.total.targets['conversion']?.status === 'RED'
            ? 'RED'
            : e.total.targets['conversion']?.status === 'GREEN'
              ? 'GREEN'
              : undefined,
        drill: { register: 'enquiries', params: { ...e.total.stages[4]!.drill.params } },
      },
    ];
    if (p)
      tiles.push({
        id: 'placement_success',
        value: p.total.success.ratePct,
        unit: 'pct',
        target: p.total.target,
        status:
          p.total.target.status === 'RED'
            ? 'RED'
            : p.total.target.status === 'GREEN'
              ? 'GREEN'
              : undefined,
        drill: { register: 'placements', params: { from: c.period.from, to: c.period.to } },
      });
    return {
      tiles,
      sections: { enquiryFunnel: e.total, ...(p ? { placementFunnel: p.total } : {}) },
    };
  }

  /** Zone and branch league summary from the funnel aggregates (needs the other-branch performance group). */
  private async leagueBlock(c: Ctx): Promise<Block> {
    if (!this.canBreakdown(c.user)) return {};
    const q = this.periodQ(c);
    const rows = async (groupBy: 'zone' | 'branch') => {
      const [e, p] = await Promise.all([
        this.analytics.enquiryFunnel(c.user, { ...q, groupBy }),
        this.analytics.placementFunnel(c.user, { ...q, groupBy }),
      ]);
      const pm = new Map(p.data.map((r) => [r.key, r]));
      return e.data
        .map((r) => ({
          key: r.key,
          label: r.label,
          received: r.counts.received,
          converted: r.counts.converted,
          conversionPct: r.rates.conversionPct,
          placed: pm.get(r.key)?.counts.placed ?? 0,
          failed: pm.get(r.key)?.counts.failed ?? 0,
          successRatePct: pm.get(r.key)?.success.ratePct ?? null,
          drill: r.stages[0]!.drill,
        }))
        .sort(
          (a, b) =>
            (b.conversionPct ?? -1) - (a.conversionPct ?? -1) ||
            String(a.label).localeCompare(String(b.label)),
        );
    };
    const [zones, branches] = await Promise.all([rows('zone'), rows('branch')]);
    return { sections: { league: { zones, branches } } };
  }

  private async vehicleShareBlock(c: Ctx): Promise<Block> {
    const v = await this.analytics.vehicleShare(c.user, { ...this.periodQ(c), period: c.q.period });
    return { sections: { vehicleShare: v.total } };
  }

  /** Anomalous quotes in the period (quote flagged against its benchmark); needs vendor-rate visibility. */
  private async rateVarianceBlock(c: Ctx): Promise<Block> {
    if (!canSeeVendorRate(c.user) || !this.can(c.user, 'quotes.view_all')) return {};
    const where = (await this.registers.whereFor(
      'quotes',
      { from: c.period.from, to: c.period.to, branchId: c.q.branchId },
      c.user,
    )) as Prisma.QuoteWhereInput;
    const [total, anomalous] = await Promise.all([
      this.prisma.quote.count({ where }),
      this.prisma.quote.count({ where: { AND: [where, { anomalyFlag: true }] } }),
    ]);
    return {
      tiles: [
        {
          id: 'anomalous_quotes',
          value: anomalous,
          unit: 'count',
          drill: { register: 'quotes', params: { from: c.period.from, to: c.period.to } },
        },
      ],
      sections: { rateVariance: { quotes: total, anomalous, anomalousPct: pct(anomalous, total) } },
    };
  }

  /** Month cost of messages (commercial: `comms.cost`). */
  private async costBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'comms.cost')) return {};
    const s = await this.cost.summary(c.user, {
      month: c.period.to.slice(0, 7),
      branchId: c.q.branchId,
    });
    return {
      tiles: [{ id: 'message_cost', value: s.totals.costPaise, unit: 'paise' }],
      sections: {
        messagingCost: {
          month: s.month,
          totals: s.totals,
          budget: s.budget,
          byBranch: this.canBreakdown(c.user) ? s.byBranch : [],
        },
      },
    };
  }

  /** Margin = client rate minus vendor rate of confirmed lines (needs the margin group; the block is absent otherwise). */
  private async marginBlock(c: Ctx, trend: boolean): Promise<Block> {
    if (!c.user.fieldGroups.has('margin')) return {};
    const scopeSql = fragmentToSql(
      await this.scope.fragment(c.user, { branch: 'branch_id', owner: 'owner_id' }),
      'p',
    );
    const from = new Date(`${c.period.from}T00:00:00+05:30`);
    const to = new Date(`${addDays(c.period.to, 1)}T00:00:00+05:30`);
    const branch = c.q.branchId
      ? Prisma.sql`AND p.branch_id = ${c.q.branchId}::uuid`
      : Prisma.empty;
    const [row] = await this.prisma.$queryRaw<{ margin: bigint | null; lines: number }[]>`
      SELECT COALESCE(SUM(p.client_rate_paise - pa.rate_paise), 0)::bigint AS margin, count(*)::int AS lines
      FROM placement_allocations pa JOIN placements p ON p.id = pa.placement_id
      WHERE pa.status IN ('CONFIRMED','COMPLETED') AND NOT pa.is_internal_rate AND pa.rate_paise IS NOT NULL
        AND p.client_rate_paise IS NOT NULL AND p.deleted_at IS NULL
        AND p.created_at >= ${from} AND p.created_at < ${to} AND ${scopeSql} ${branch}`;
    const sections: Record<string, unknown> = {
      margin: { marginPaise: Number(row?.margin ?? 0), lines: row?.lines ?? 0 },
    };
    if (trend) {
      const since = new Date(`${addDays(monthStart(c.period.to), -150)}T00:00:00+05:30`);
      const t = await this.prisma.$queryRaw<{ month: string; margin: bigint }[]>`
        SELECT to_char(p.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
               COALESCE(SUM(p.client_rate_paise - pa.rate_paise), 0)::bigint AS margin
        FROM placement_allocations pa JOIN placements p ON p.id = pa.placement_id
        WHERE pa.status IN ('CONFIRMED','COMPLETED') AND NOT pa.is_internal_rate AND pa.rate_paise IS NOT NULL
          AND p.client_rate_paise IS NOT NULL AND p.deleted_at IS NULL AND p.created_at >= ${since} AND ${scopeSql}
        GROUP BY 1 ORDER BY 1`;
      sections['marginTrend'] = t.map((r) => ({ month: r.month, marginPaise: Number(r.margin) }));
    }
    return { tiles: [{ id: 'margin', value: Number(row?.margin ?? 0), unit: 'paise' }], sections };
  }

  /** Average completed-placement rate per month (vendor rates: `rates.view`), own fleet excluded. */
  private async rateTrendBlock(c: Ctx): Promise<Block> {
    if (!canSeeVendorRate(c.user)) return {};
    const scopeSql = fragmentToSql(
      await this.scope.fragment(c.user, { branch: 'branch_id' }),
      'rh',
    );
    const since = new Date(`${addDays(monthStart(c.period.to), -150)}T00:00:00+05:30`);
    const t = await this.prisma.$queryRaw<{ month: string; avg: number; n: number }[]>`
      SELECT to_char(rh.placed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
             round(avg(rh.rate_paise))::int AS avg, count(*)::int AS n
      FROM rate_history rh WHERE NOT rh.is_internal AND rh.placed_at >= ${since} AND ${scopeSql}
      GROUP BY 1 ORDER BY 1`;
    return {
      sections: {
        rateTrend: t.map((r) => ({ month: r.month, averageRatePaise: r.avg, sampleSize: r.n })),
      },
    };
  }

  private async volumeBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'placements.view')) return {};
    const p = await this.analytics.placementFunnel(c.user, {
      ...this.periodQ(c),
      period: c.q.period,
    });
    return {
      tiles: [
        {
          id: 'placements_completed',
          value: p.total.counts.placed,
          unit: 'count',
          drill: {
            register: 'placements',
            params: { from: c.period.from, to: c.period.to, stage: 'placed' },
          },
        },
      ],
    };
  }

  private async wonLostBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'analytics.funnels')) return {};
    const e = await this.analytics.enquiryFunnel(c.user, {
      ...this.periodQ(c),
      period: c.q.period,
    });
    const k = e.total.counts;
    const base = { from: c.period.from, to: c.period.to };
    return {
      tiles: [
        {
          id: 'won',
          value: k.converted + k.closedWon,
          unit: 'count',
          drill: { register: 'enquiries', params: { ...base, status: 'CONVERTED,CLOSED_WON' } },
        },
        {
          id: 'lost',
          value: k.closedLost,
          unit: 'count',
          drill: { register: 'lost-business', params: base },
        },
        {
          id: 'rate_not_updated',
          value: k.rateNotUpdated,
          unit: 'count',
          drill: { register: 'lost-business', params: { ...base, reasonCode: 'RATE_NOT_UPDATED' } },
        },
      ],
    };
  }

  private async lostReasonsBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'analytics.funnels')) return {};
    const l = await this.analytics.lostBusiness(c.user, {
      ...this.periodQ(c),
      period: c.q.period,
      by: 'reason',
    });
    return { sections: { lostReasons: l.data.slice(0, TOP) } };
  }

  private async topClientsBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'enquiries.view')) return {};
    const where = await this.enquiryWhere(c, { ...this.periodQ(c), stage: 'received' });
    const g = await this.prisma.enquiry.groupBy({
      by: ['clientId'],
      where,
      _count: { _all: true },
      orderBy: { _count: { clientId: 'desc' } },
      take: TOP,
    });
    const names = new Map(
      (
        await this.prisma.client.findMany({
          where: { id: { in: g.map((x) => x.clientId) } },
          select: { id: true, name: true },
        })
      ).map((x) => [x.id, x.name]),
    );
    return {
      sections: {
        topClients: g.map((x) => ({
          clientId: x.clientId,
          name: names.get(x.clientId) ?? null,
          enquiries: x._count._all,
          drill: {
            register: 'enquiries',
            params: { ...this.periodQ(c), clientId: x.clientId, stage: 'received' },
          },
        })),
      },
    };
  }

  /** Red items (R-28): each is a count, the oldest age and the first few records, with the register filter behind it. */
  private async redBlock(c: Ctx, ids: string[], ownOnly = false): Promise<Block> {
    const u = c.user;
    const own = ownOnly ? this.ownOnly(c) : {};
    const out: RedItem[] = [];
    const nameOf = (r: { branch?: { name: string } | null; owner?: { name: string } | null }) => ({
      branch: r.branch?.name ?? null,
      owner: r.owner?.name ?? null,
    });
    for (const id of ids) {
      if (id === 'rate_not_updated' && this.can(u, 'enquiries.view')) {
        const where = {
          AND: [
            await this.enquiryWhere(c, { branchId: c.q.branchId, status: 'RATE_NOT_UPDATED' }),
            own,
          ],
        } as Prisma.EnquiryWhereInput;
        const [count, rows] = await Promise.all([
          this.prisma.enquiry.count({ where }),
          this.prisma.enquiry.findMany({
            where,
            orderBy: { rateDueAt: 'asc' },
            take: TOP,
            select: {
              id: true,
              number: true,
              rateDueAt: true,
              createdAt: true,
              branch: { select: { name: true } },
              owner: { select: { name: true } },
            },
          }),
        ]);
        out.push({
          id,
          count,
          oldestAt: rows[0]?.rateDueAt ?? rows[0]?.createdAt ?? null,
          drill: { register: 'enquiries', params: { status: 'RATE_NOT_UPDATED' } },
          items: rows.map((r) => ({
            id: r.id,
            number: r.number,
            ...nameOf(r),
            since: r.rateDueAt ?? r.createdAt,
          })),
        });
      } else if (id === 'overdue_placements' && this.can(u, 'placements.view')) {
        const where = {
          AND: [
            await this.placementWhere(c, { branchId: c.q.branchId, overdue: true }),
            { status: { in: [...ACTIVE_PLACEMENT] } },
            own,
          ],
        } as Prisma.PlacementWhereInput;
        const [count, rows] = await Promise.all([
          this.prisma.placement.count({ where }),
          this.prisma.placement.findMany({
            where,
            orderBy: { deadlineAt: 'asc' },
            take: TOP,
            select: {
              id: true,
              number: true,
              deadlineAt: true,
              branch: { select: { name: true } },
              owner: { select: { name: true } },
            },
          }),
        ]);
        out.push({
          id,
          count,
          oldestAt: rows[0]?.deadlineAt ?? null,
          drill: {
            register: 'placements',
            params: { overdue: true, status: ACTIVE_PLACEMENT.join(',') },
          },
          items: rows.map((r) => ({
            id: r.id,
            number: r.number,
            ...nameOf(r),
            since: r.deadlineAt,
          })),
        });
      } else if ((id === 'overdue_tasks' || id === 'escalations_l2') && this.can(u, 'tasks.view')) {
        const base = await this.scope.scoped<Prisma.TaskWhereInput>(u, 'Task', {
          status: { in: [...OPEN_TASK] },
          ...(id === 'overdue_tasks' ? { overdue: true } : { escalationLevel: { gte: 2 } }),
          ...(c.q.branchId ? { branchId: c.q.branchId } : {}),
          ...(ownOnly && u.employeeId ? { assigneeId: u.employeeId } : {}),
        });
        const [count, rows] = await Promise.all([
          this.prisma.task.count({ where: base }),
          this.prisma.task.findMany({
            where: base,
            orderBy: { dueAt: 'asc' },
            take: TOP,
            select: {
              id: true,
              dueAt: true,
              type: true,
              emailThreadId: true,
              enquiry: { select: { number: true } },
              placement: { select: { number: true } },
              branch: { select: { name: true } },
              assignee: { select: { name: true } },
            },
          }),
        ]);
        out.push({
          id,
          count,
          oldestAt: rows[0]?.dueAt ?? null,
          drill: {
            path: '/tasks',
            params: id === 'overdue_tasks' ? { overdue: true } : { minEscalationLevel: 2 },
          },
          items: rows.map((r) => ({
            id: r.id,
            number: r.enquiry?.number ?? r.placement?.number ?? null,
            branch: r.branch.name,
            owner: r.assignee.name,
            since: r.dueAt,
            taskType: r.type,
            entity: taskEntity(r),
          })),
        });
      }
    }
    return { red: out };
  }

  // ------------------------------------------------------------------ branch manager

  private async branchWorkBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'tasks.view')) return {};
    const where = await this.scope.scoped<Prisma.TaskWhereInput>(c.user, 'Task', {
      status: { in: [...OPEN_TASK] },
      ...(c.q.branchId ? { branchId: c.q.branchId } : {}),
    });
    const [pending, overdue, byAssignee] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.count({ where: { AND: [where, { overdue: true }] } }),
      this.prisma.task.groupBy({ by: ['assigneeId'], where, _count: { _all: true } }),
    ]);
    const overdueBy = await this.prisma.task.groupBy({
      by: ['assigneeId'],
      where: { AND: [where, { overdue: true }] },
      _count: { _all: true },
    });
    const names = new Map(
      (
        await this.prisma.employee.findMany({
          where: { id: { in: byAssignee.map((x) => x.assigneeId) } },
          select: { id: true, name: true },
        })
      ).map((e) => [e.id, e.name]),
    );
    const od = new Map(overdueBy.map((x) => [x.assigneeId, x._count._all]));
    return {
      tiles: [
        {
          id: 'pending_tasks',
          value: pending,
          unit: 'count',
          drill: { path: '/tasks', params: { status: 'OPEN,ACKNOWLEDGED,PAUSED' } },
        },
        {
          id: 'overdue_tasks',
          value: overdue,
          unit: 'count',
          status: overdue > 0 ? 'RED' : 'GREEN',
          drill: { path: '/tasks', params: { overdue: true } },
        },
      ],
      sections: {
        workload: byAssignee
          .map((x) => ({
            employeeId: x.assigneeId,
            name: names.get(x.assigneeId) ?? null,
            open: x._count._all,
            overdue: od.get(x.assigneeId) ?? 0,
          }))
          .sort((a, b) => b.open - a.open),
      },
    };
  }

  private async ownFleetBlock(c: Ctx, freeOnly = false): Promise<Block> {
    if (
      !this.can(c.user, 'ownfleet.update') &&
      !this.can(c.user, 'placements.own_fleet') &&
      !this.can(c.user, 'supply.view_eligible_vendors')
    )
      return {};
    const where = await this.scope.scoped<Prisma.VehicleWhereInput>(c.user, 'Vehicle', {
      isOwnFleet: true,
      isActive: true,
      deletedAt: null,
      ...(c.q.branchId ? { homeBranchId: c.q.branchId } : {}),
    });
    const g = await this.prisma.vehicle.groupBy({ by: ['status'], where, _count: { _all: true } });
    const byStatus = Object.fromEntries(g.map((r) => [r.status, r._count._all]));
    const sections: Record<string, unknown> = { ownFleet: byStatus };
    if (freeOnly) {
      const free = await this.prisma.vehicle.findMany({
        where: { AND: [where, { status: 'AVAILABLE' }] },
        orderBy: { regNo: 'asc' },
        take: 20,
        select: {
          id: true,
          regNo: true,
          vehicleType: { select: { name: true } },
          homeBranch: { select: { id: true, name: true } },
        },
      });
      sections['freeVehicles'] = free.map((v) => ({
        id: v.id,
        regNo: v.regNo,
        vehicleType: v.vehicleType.name,
        homeBranch: v.homeBranch?.name ?? null,
      }));
    }
    return {
      tiles: [
        { id: 'own_fleet_available', value: Number(byStatus['AVAILABLE'] ?? 0), unit: 'count' },
      ],
      sections,
    };
  }

  private async escalationsToMeBlock(c: Ctx): Promise<Block> {
    if (!c.user.employeeId) return {};
    const rows = await this.prisma.taskEscalation.findMany({
      where: {
        targetEmployeeId: c.user.employeeId,
        acknowledgedAt: null,
        task: { status: { in: [...OPEN_TASK] } },
      },
      orderBy: { firedAt: 'asc' },
      take: 20,
      select: {
        id: true,
        level: true,
        reason: true,
        firedAt: true,
        task: {
          select: {
            id: true,
            type: true,
            emailThreadId: true,
            branch: { select: { name: true } },
            enquiry: { select: { number: true } },
            placement: { select: { number: true } },
          },
        },
      },
    });
    return {
      tiles: [
        {
          id: 'escalations_to_me',
          value: rows.length,
          unit: 'count',
          status: rows.length ? 'RED' : 'GREEN',
        },
      ],
      sections: {
        escalationsToMe: rows.map((r) => ({
          id: r.id,
          taskId: r.task.id,
          level: r.level,
          reason: r.reason,
          firedAt: r.firedAt,
          branch: r.task.branch.name,
          number: r.task.enquiry?.number ?? r.task.placement?.number ?? null,
          taskType: r.task.type,
          entity: taskEntity(r.task),
        })),
      },
    };
  }

  // ------------------------------------------------------------------ executives

  /** My tasks with timers, and the brokers still to call (recipients who have not replied). */
  private async myTasksBlock(c: Ctx): Promise<Block> {
    const u = c.user;
    if (!u.employeeId || !this.can(u, 'tasks.view')) return {};
    const tasks = await this.prisma.task.findMany({
      where: { assigneeId: u.employeeId, status: { in: [...OPEN_TASK] } },
      orderBy: { dueAt: 'asc' },
      take: 30,
      select: {
        id: true,
        type: true,
        status: true,
        priority: true,
        dueAt: true,
        ackDueAt: true,
        overdue: true,
        enquiryId: true,
        placementId: true,
        enquiry: { select: { number: true } },
        placement: { select: { number: true } },
      },
    });
    const enquiryIds = tasks.map((t) => t.enquiryId).filter((x): x is string => !!x);
    const placementIds = tasks.map((t) => t.placementId).filter((x): x is string => !!x);
    const pending = await this.prisma.requirementRecipient.groupBy({
      by: ['enquiryId', 'placementId'],
      where: {
        kind: 'VENDOR',
        contactStatus: { in: ['SENT', 'DELIVERED', 'SEEN'] },
        OR: [{ enquiryId: { in: enquiryIds } }, { placementId: { in: placementIds } }],
      },
      _count: { _all: true },
    });
    const toCall = new Map(pending.map((p) => [p.enquiryId ?? p.placementId ?? '', p._count._all]));
    const now = c.now.getTime();
    return {
      tiles: [
        {
          id: 'my_open_tasks',
          value: tasks.length,
          unit: 'count',
          drill: { path: '/tasks', params: { mine: true } },
        },
        {
          id: 'my_overdue_tasks',
          value: tasks.filter((t) => t.overdue).length,
          unit: 'count',
          status: tasks.some((t) => t.overdue) ? 'RED' : 'GREEN',
        },
      ],
      sections: {
        myTasks: tasks.map((t) => ({
          id: t.id,
          type: t.type,
          status: t.status,
          priority: t.priority,
          number: t.enquiry?.number ?? t.placement?.number ?? null,
          dueAt: t.dueAt,
          ackDueAt: t.ackDueAt,
          dueInSec: Math.round((t.dueAt.getTime() - now) / 1000),
          overdue: t.overdue,
          brokersToCall: toCall.get(t.enquiryId ?? t.placementId ?? '') ?? 0,
        })),
      },
    };
  }

  /** Allocation lines waiting for confirmation, earliest reporting time first (US-M13-05.4). */
  private async pendingConfirmationsBlock(c: Ctx): Promise<Block> {
    if (!this.can(c.user, 'placements.view')) return {};
    const pw = await this.placementWhere(c, {});
    const rows = await this.prisma.placementAllocation.findMany({
      where: { status: 'SELECTED', placement: { is: pw } },
      orderBy: [{ reportingAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: 20,
      select: {
        id: true,
        lineNo: true,
        reportingAt: true,
        source: true,
        placement: { select: { id: true, number: true, branch: { select: { name: true } } } },
      },
    });
    return {
      tiles: [{ id: 'pending_confirmations', value: rows.length, unit: 'count' }],
      sections: {
        pendingConfirmations: rows.map((r) => ({
          id: r.id,
          placementId: r.placement.id,
          number: r.placement.number,
          lineNo: r.lineNo,
          reportingAt: r.reportingAt,
          source: r.source,
          branch: r.placement.branch.name,
        })),
      },
    };
  }

  /** Marketing: my open enquiries with countdowns, the rate-to-send badge and best quote against the benchmark. */
  private async myEnquiriesBlock(c: Ctx): Promise<Block> {
    const u = c.user;
    if (!u.employeeId || !this.can(u, 'enquiries.view')) return {};
    const where = await this.enquiryWhere(c, {
      ownerId: u.employeeId,
      status: ACTIVE_ENQUIRY.join(','),
    });
    const rows = await this.prisma.enquiry.findMany({
      where,
      orderBy: { quoteDeadlineAt: { sort: 'asc', nulls: 'last' } },
      take: 20,
      select: {
        id: true,
        number: true,
        status: true,
        quoteDeadlineAt: true,
        rateDueAt: true,
        rateSentAt: true,
        firstQuoteAt: true,
        clientRatePaise: true,
        client: { select: { name: true } },
        _count: { select: { quotes: true } },
        enquiryLines: {
          orderBy: { lineNo: 'asc' },
          take: 1,
          select: { routeId: true, vehicleTypeId: true },
        },
        quotes: {
          where: { status: { in: ['SUBMITTED', 'SELECTED'] } },
          orderBy: { ratePaise: 'asc' },
          take: 1,
          select: { ratePaise: true },
        },
      },
    });
    const showRates = canSeeVendorRate(u);
    const bench = showRates
      ? await Promise.all(
          rows.map((r) =>
            r.enquiryLines[0]
              ? this.rates.benchmark(r.enquiryLines[0].routeId, r.enquiryLines[0].vehicleTypeId)
              : Promise.resolve(null),
          ),
        )
      : [];
    const now = c.now.getTime();
    const myPlacements = this.can(u, 'placements.view')
      ? await this.prisma.placement.count({
          where: {
            AND: [
              await this.placementWhere(c, { ownerId: u.employeeId }),
              { status: { in: [...ACTIVE_PLACEMENT] } },
            ],
          },
        })
      : null;
    const today = istDay(c.now);
    return {
      tiles: [
        {
          id: 'my_open_enquiries',
          value: rows.length,
          unit: 'count',
          drill: {
            register: 'enquiries',
            params: { ownerId: u.employeeId, status: ACTIVE_ENQUIRY.join(',') },
          },
        },
        ...(myPlacements === null
          ? []
          : [
              {
                id: 'my_open_placements',
                value: myPlacements,
                unit: 'count' as const,
                drill: {
                  register: 'placements',
                  params: { ownerId: u.employeeId, status: ACTIVE_PLACEMENT.join(',') },
                },
              },
            ]),
        {
          id: 'my_today',
          value: rows.filter((r) => r.quoteDeadlineAt && istDay(r.quoteDeadlineAt) === today)
            .length,
          unit: 'count',
        },
      ],
      sections: {
        myEnquiries: rows.map((r, i) => ({
          id: r.id,
          number: r.number,
          client: r.client.name,
          status: r.status,
          quoteDeadlineAt: r.quoteDeadlineAt,
          quoteDeadlineInSec: r.quoteDeadlineAt
            ? Math.round((r.quoteDeadlineAt.getTime() - now) / 1000)
            : null,
          quotesReceived: r._count.quotes,
          rateToSend: !r.rateSentAt && !!r.firstQuoteAt && r.status !== 'RATE_NOT_UPDATED',
          rateDueAt: r.rateSentAt ? null : r.rateDueAt,
          rateDueInSec:
            !r.rateSentAt && r.rateDueAt ? Math.round((r.rateDueAt.getTime() - now) / 1000) : null,
          clientRatePaise: r.clientRatePaise === null ? null : Number(r.clientRatePaise),
          ...(showRates
            ? {
                bestQuotePaise: r.quotes[0] ? Number(r.quotes[0].ratePaise) : null,
                benchmarkAvgPaise: bench[i]?.m3?.avgPaise ?? bench[i]?.m1?.avgPaise ?? null,
              }
            : {}),
        })),
      },
    };
  }

  // ------------------------------------------------------------------ area (RM, Zonal Head, GM, VP)

  /** Branches side by side with red items, escalations and funnel numbers; a branch is red from a level-2 escalation. */
  private async areaBlock(c: Ctx): Promise<Block> {
    const u = c.user;
    const branches = await this.prisma.branch.findMany({
      where: {
        isActive: true,
        ...(u.scope.company ? {} : { id: { in: u.scope.branchIds } }),
        ...(c.q.branchId ? { id: c.q.branchId } : {}),
      },
      select: {
        id: true,
        name: true,
        regionId: true,
        zoneId: true,
        region: { select: { name: true } },
        zone: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });
    const ids = branches.map((b) => b.id);
    const canTasks = this.can(u, 'tasks.view');
    const taskBase = canTasks
      ? await this.scope.scoped<Prisma.TaskWhereInput>(u, 'Task', {
          status: { in: [...OPEN_TASK] },
          branchId: { in: ids },
        })
      : null;
    const enqBase = this.can(u, 'enquiries.view') ? await this.enquiryWhere(c, {}) : null;
    const [overdue, l2, rnu, oldest, funnel] = await Promise.all([
      taskBase
        ? this.prisma.task.groupBy({
            by: ['branchId'],
            where: { AND: [taskBase, { overdue: true }] },
            _count: { _all: true },
            _min: { dueAt: true },
          })
        : [],
      taskBase
        ? this.prisma.task.groupBy({
            by: ['branchId'],
            where: { AND: [taskBase, { escalationLevel: { gte: 2 } }] },
            _count: { _all: true },
          })
        : [],
      enqBase
        ? this.prisma.enquiry.groupBy({
            by: ['branchId'],
            where: { AND: [enqBase, { status: 'RATE_NOT_UPDATED' }, { branchId: { in: ids } }] },
            _count: { _all: true },
          })
        : [],
      taskBase
        ? this.prisma.task.groupBy({
            by: ['branchId'],
            where: {
              AND: [taskBase, { OR: [{ overdue: true }, { escalationLevel: { gte: 2 } }] }],
            },
            _min: { dueAt: true },
          })
        : [],
      this.can(u, 'analytics.funnels')
        ? this.analytics.enquiryFunnel(u, { ...this.periodQ(c), groupBy: 'branch' })
        : Promise.resolve(null),
    ]);
    const m = <T extends { branchId: string }>(rows: T[]) =>
      new Map(rows.map((r) => [r.branchId, r]));
    const od = m(overdue as { branchId: string; _count: { _all: number } }[]);
    const l2m = m(l2 as { branchId: string; _count: { _all: number } }[]);
    const rm = m(rnu as { branchId: string; _count: { _all: number } }[]);
    const om = m(oldest as { branchId: string; _min: { dueAt: Date | null } }[]);
    const fm = new Map((funnel?.data ?? []).map((r) => [r.key, r]));
    const rows = branches.map((b) => {
      const counts = {
        escalationsL2: l2m.get(b.id)?._count._all ?? 0,
        overdue: od.get(b.id)?._count._all ?? 0,
        rateNotUpdated: rm.get(b.id)?._count._all ?? 0,
      };
      const f = fm.get(b.id);
      return {
        branchId: b.id,
        name: b.name,
        regionId: b.regionId,
        region: b.region.name,
        zone: b.zone.name,
        heat: branchHeat(counts),
        ...counts,
        oldestOverdueAt: om.get(b.id)?._min.dueAt ?? null,
        received: f?.counts.received ?? null,
        converted: f?.counts.converted ?? null,
        conversionPct: f?.rates.conversionPct ?? null,
        drill: { register: 'enquiries', params: { ...this.periodQ(c), branchId: b.id } },
      };
    });
    const regions = [...new Map(rows.map((r) => [r.regionId, r.region])).entries()].map(
      ([id, name]) => {
        const rs = rows.filter((r) => r.regionId === id);
        return {
          regionId: id,
          name,
          branches: rs.length,
          escalationsL2: rs.reduce((s, r) => s + r.escalationsL2, 0),
          overdue: rs.reduce((s, r) => s + r.overdue, 0),
          rateNotUpdated: rs.reduce((s, r) => s + r.rateNotUpdated, 0),
          heat: branchHeat({
            escalationsL2: rs.reduce((s, r) => s + r.escalationsL2, 0),
            overdue: rs.reduce((s, r) => s + r.overdue, 0),
            rateNotUpdated: rs.reduce((s, r) => s + r.rateNotUpdated, 0),
          }),
        };
      },
    );
    return {
      tiles: [
        {
          id: 'red_branches',
          value: rows.filter((r) => r.heat === 'RED').length,
          unit: 'count',
          status: rows.some((r) => r.heat === 'RED') ? 'RED' : 'GREEN',
        },
      ],
      sections: { branches: rows, regions },
    };
  }
}

const none = (): Promise<Block> => Promise.resolve({});
