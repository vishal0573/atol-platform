import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { addDays, dayStart, istDay } from '../analytics/domain/period';
import { fragmentToSql } from '../analytics/scope-sql';
import { DEFAULT_TREND_ALERTS, TrendAlertSettings } from '../config/analytics-settings';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { trendAlert } from '../rate-analysis/domain/stats';
import type { TrendAlertsQueryDto } from './dto/drilldown.dto';

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v ?? 0);

/**
 * Route trend alerts (M20, ATOL-610): once a day the average vendor rate of the last `windowDays` is compared with the
 * `baselineDays` before it for every route and vehicle type; a move of at least `thresholdPct` (both windows with
 * `minSamples` lines) is stored once per route and day and sent through NotificationsService to the configured roles.
 * The notification carries the percentage only, never a rate.
 */
@Injectable()
export class TrendService {
  private readonly logger = new Logger(TrendService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly scope: ScopeService,
  ) {}

  async config(): Promise<TrendAlertSettings> {
    return { ...DEFAULT_TREND_ALERTS, ...(await this.settings.get('analytics.trendAlerts')) };
  }

  async setConfig(actor: AuthUser, value: TrendAlertSettings): Promise<TrendAlertSettings> {
    await this.settings.set(actor, 'analytics.trendAlerts', value, { scope: 'GLOBAL' });
    return this.config();
  }

  /** Idempotent: one row per route, vehicle type and IST day, notified only when it was newly stored. */
  async check(now: Date = new Date()): Promise<{ checked: number; alerts: number }> {
    const cfg = await this.config();
    if (!cfg.enabled) return { checked: 0, alerts: 0 };
    const today = istDay(now);
    const recentFrom = dayStart(addDays(today, -(cfg.windowDays - 1)));
    const baseFrom = dayStart(addDays(today, -(cfg.windowDays - 1) - cfg.baselineDays));
    const end = dayStart(addDays(today, 1));
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT route_id::text AS route_id, vehicle_type_id::text AS vehicle_type_id,
        count(*) FILTER (WHERE placed_at >= ${recentFrom})::int AS recent_n,
        COALESCE(avg(rate_paise) FILTER (WHERE placed_at >= ${recentFrom}), 0)::float8 AS recent_avg,
        count(*) FILTER (WHERE placed_at < ${recentFrom})::int AS base_n,
        COALESCE(avg(rate_paise) FILTER (WHERE placed_at < ${recentFrom}), 0)::float8 AS base_avg
      FROM rate_history
      WHERE NOT is_internal AND placed_at >= ${baseFrom} AND placed_at < ${end}
      GROUP BY 1, 2`;
    let alerts = 0;
    for (const r of rows) {
      const hit = trendAlert(
        { avgPaise: num(r['recent_avg']), n: num(r['recent_n']) },
        { avgPaise: num(r['base_avg']), n: num(r['base_n']) },
        cfg,
      );
      if (!hit) continue;
      const routeId = String(r['route_id']);
      const vehicleTypeId = String(r['vehicle_type_id']);
      const day = new Date(`${today}T00:00:00Z`);
      try {
        await this.prisma.trendAlert.create({
          data: {
            routeId,
            vehicleTypeId,
            day,
            direction: hit.direction,
            changePct: hit.changePct,
            thresholdPct: cfg.thresholdPct,
            currentAvgPaise: BigInt(Math.round(num(r['recent_avg']))),
            baselineAvgPaise: BigInt(Math.round(num(r['base_avg']))),
            currentN: num(r['recent_n']),
            baselineN: num(r['base_n']),
          },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
      alerts++;
      await this.notify(routeId, vehicleTypeId, hit.changePct, hit.direction, cfg, today);
    }
    return { checked: rows.length, alerts };
  }

  private async notify(
    routeId: string,
    vehicleTypeId: string,
    changePct: number,
    direction: 'UP' | 'DOWN',
    cfg: TrendAlertSettings,
    today: string,
  ): Promise<void> {
    if (!cfg.roles.length) return;
    try {
      const [route, vt] = await Promise.all([
        this.prisma.route.findUnique({
          where: { id: routeId },
          select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
        }),
        this.prisma.vehicleType.findUnique({
          where: { id: vehicleTypeId },
          select: { name: true },
        }),
      ]);
      const up = direction === 'UP';
      await this.notifications.notify(
        { roles: cfg.roles },
        {
          type: 'analytics.trend',
          titleKey: up ? 'notif.analytics.trend_up.title' : 'notif.analytics.trend_down.title',
          bodyKey: up ? 'notif.analytics.trend_up.body' : 'notif.analytics.trend_down.body',
          params: {
            route: route ? `${route.origin.name} - ${route.destination.name}` : routeId,
            vehicleType: vt?.name ?? '',
            pct: Math.abs(changePct),
            days: cfg.windowDays,
          },
          severity: 'WARN',
          entityType: 'Route',
          entityId: routeId,
          deepLink: `/analytics/heatmap?route=${routeId}&vehicleType=${vehicleTypeId}`,
          dedupeKey: `trend:${routeId}:${vehicleTypeId}:${today}`,
        },
      );
    } catch (e) {
      this.logger.warn(`trend notification failed: ${String(e)}`);
    }
  }

  /** Alerts of the last `days` days on routes the viewer has rate history for; amounts only with `rates.view`. */
  async list(user: AuthUser, q: TrendAlertsQueryDto) {
    const days = q.days ?? 30;
    const since = new Date(`${addDays(istDay(new Date()), -days)}T00:00:00Z`);
    const scoped = fragmentToSql(await this.scope.fragment(user, { branch: 'branch_id' }), 'h');
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT a.id::text AS id, a.route_id::text AS route_id, a.vehicle_type_id::text AS vehicle_type_id, a.day,
        a.direction, a.change_pct::float8 AS change_pct, a.threshold_pct::float8 AS threshold_pct,
        a.current_avg_paise::bigint AS cur, a.baseline_avg_paise::bigint AS base, a.current_n, a.baseline_n
      FROM trend_alerts a
      WHERE a.day >= ${since}::date
        AND EXISTS (SELECT 1 FROM rate_history h WHERE h.route_id = a.route_id AND h.vehicle_type_id = a.vehicle_type_id
          AND h.placed_at >= ${since} - interval '365 days' AND ${scoped})
      ORDER BY a.day DESC, abs(a.change_pct) DESC LIMIT 200`;
    const routes = new Map(
      (
        await this.prisma.route.findMany({
          where: { id: { in: [...new Set(rows.map((r) => String(r['route_id'])))] } },
          select: {
            id: true,
            origin: { select: { name: true } },
            destination: { select: { name: true } },
          },
        })
      ).map((r) => [r.id, `${r.origin.name} - ${r.destination.name}`]),
    );
    const vts = new Map(
      (
        await this.prisma.vehicleType.findMany({
          where: { id: { in: [...new Set(rows.map((r) => String(r['vehicle_type_id'])))] } },
          select: { id: true, name: true },
        })
      ).map((v) => [v.id, v.name]),
    );
    const showRates = user.permissions.has('rates.view');
    return {
      data: rows.map((r) => ({
        id: String(r['id']),
        day: (r['day'] as Date).toISOString().slice(0, 10),
        route: { id: r['route_id'], label: routes.get(String(r['route_id'])) ?? null },
        vehicleType: {
          id: r['vehicle_type_id'],
          name: vts.get(String(r['vehicle_type_id'])) ?? null,
        },
        direction: r['direction'],
        changePct: num(r['change_pct']),
        thresholdPct: num(r['threshold_pct']),
        sample: { recent: num(r['current_n']), baseline: num(r['baseline_n']) },
        ...(showRates ? { recentAvgPaise: num(r['cur']), baselineAvgPaise: num(r['base']) } : {}),
      })),
    };
  }
}
