import { Inject, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { overlayVersion } from '../../config/config-overlay';
import { ClsService } from 'nestjs-cls';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TimersService } from '../requirements/timers.service';
import { GoogleMapsClient, MAPS_CLIENT, MapsClient } from './maps.client';

const startOfDayIst = (d: Date): Date => {
  const ist = new Date(d.getTime() + 5.5 * 3_600_000);
  return new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 5.5 * 3_600_000,
  );
};
const startOfMonthIst = (d: Date): Date => {
  const ist = new Date(d.getTime() + 5.5 * 3_600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3_600_000);
};

export type DistanceOutcome =
  | { status: 'CACHED'; distanceKm: number | null }
  | { status: 'FETCHED'; distanceKm: number }
  | { status: 'DISABLED' }
  | { status: 'NO_LOCATION' };

/**
 * Route road distance from Google (ATOL-629): cached per route (one call per route until a refresh is asked for),
 * switched off until GOOGLE_MAPS_ENABLED and a key are set, a daily call cap, and every call costed in `maps_api_calls`.
 */
/** BullMQ job id for a distance lookup: one per route and day, or per route and minute when forced. */
export function distanceJobId(routeId: string, force: boolean, now: Date = new Date()): string {
  const iso = now.toISOString();
  return force
    ? `dist-${routeId}-${iso.slice(0, 16).replace(/:/g, '')}-f`
    : `dist-${routeId}-${iso.slice(0, 10)}`;
}

@Injectable()
export class MapsDistanceService implements OnModuleInit {
  private readonly logger = new Logger(MapsDistanceService.name);
  private client?: MapsClient;
  private readonly injected: boolean;
  /** Overlay version the client was built with: an admin-saved key (D-114) rebuilds it. */
  private builtAt = -1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly timers: TimersService,
    private readonly cls: ClsService,
    @Optional() @Inject(MAPS_CLIENT) injected?: MapsClient,
  ) {
    this.client = injected;
    this.injected = !!injected;
  }

  onModuleInit(): void {
    this.timers.register('distance-fetch', (p) =>
      this.cls.run(() =>
        this.refresh(String(p['routeId']), p['force'] === true).then(() => undefined),
      ),
    );
  }

  get enabled(): boolean {
    return (
      (this.config.get('GOOGLE_MAPS_ENABLED', { infer: true }) === true &&
        !!this.config.get('GOOGLE_MAPS_API_KEY', { infer: true })) ||
      this.injected
    );
  }

  private provider(): MapsClient {
    if (this.injected && this.client) return this.client;
    if (this.client && this.builtAt === overlayVersion()) return this.client;
    this.builtAt = overlayVersion();
    this.client = new GoogleMapsClient(
      this.config.get('GOOGLE_MAPS_API_KEY', { infer: true }) as string,
      this.config.get('GOOGLE_MAPS_HTTP_TIMEOUT_MS', { infer: true }),
    );
    return this.client;
  }

  /**
   * Queues the lookup; soft-fails when Redis is unavailable. Job ids are idempotent per route and day, and per minute
   * for a forced refresh, so "Recalculate" works again later the same day while repeated clicks cost one lookup.
   */
  async enqueue(routeId: string, force = false): Promise<boolean> {
    if (!this.enabled) return false;
    return this.timers.schedule(
      'distance-fetch',
      { routeId, force },
      distanceJobId(routeId, force),
      new Date(),
    );
  }

  /** The cached distance, or one lookup when none is stored (or `force`). */
  async refresh(routeId: string, force = false): Promise<DistanceOutcome> {
    const r = await this.prisma.route.findUnique({
      where: { id: routeId },
      include: { origin: true, destination: true },
    });
    if (!r) throw new AppException('NOT_FOUND');
    if (r.distanceKm !== null && !force)
      return { status: 'CACHED', distanceKm: Number(r.distanceKm) };
    if (!this.enabled) return { status: 'DISABLED' };
    const point = (l: typeof r.origin) => ({
      lat: l.lat ? Number(l.lat) : null,
      lng: l.lng ? Number(l.lng) : null,
      label: `${l.name}, ${l.state}`,
    });
    const from = point(r.origin);
    const to = point(r.destination);
    if (from.lat === null && !from.label) return { status: 'NO_LOCATION' };

    const limits = await this.settings.get('maps.limits');
    const now = new Date();
    const today = await this.prisma.mapsApiCall.count({
      where: { createdAt: { gte: startOfDayIst(now) }, status: { in: ['OK', 'ERROR'] } },
    });
    if (today >= limits.dailyCap) {
      await this.alert('cap', `maps-cap:${now.toISOString().slice(0, 10)}`, {
        cap: limits.dailyCap,
      });
      throw new AppException('MAPS_DAILY_CAP_REACHED');
    }
    let km: number;
    try {
      km = await this.provider().distanceKm(from, to);
    } catch (e) {
      await this.prisma.mapsApiCall.create({
        data: {
          kind: 'DISTANCE',
          routeId,
          elements: 1,
          costPaise: limits.costPaisePerElement,
          status: 'ERROR',
          error: String((e as Error).message).slice(0, 200),
        },
      });
      this.logger.warn(`distance for route ${routeId} failed: ${(e as Error).message}`);
      throw new AppException('PROVIDER_UNAVAILABLE');
    }
    await this.prisma.mapsApiCall.create({
      data: {
        kind: 'DISTANCE',
        routeId,
        elements: 1,
        costPaise: limits.costPaisePerElement,
        status: 'OK',
      },
    });
    await this.prisma.route.update({
      where: { id: routeId },
      data: { distanceKm: km, distanceSource: 'GOOGLE', distanceFetchedAt: now },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Route',
      entityId: routeId,
      before: {
        distanceKm: r.distanceKm === null ? null : Number(r.distanceKm),
        source: r.distanceSource,
      },
      after: { distanceKm: km, source: 'GOOGLE' },
      reason: force ? 'refresh' : 'first lookup',
    });
    await this.checkBudget(now, limits);
    return { status: 'FETCHED', distanceKm: km };
  }

  /** Cost alert at 80 percent of the monthly credit (once a month per threshold). */
  private async checkBudget(now: Date, limits: { monthlyCreditPaise: number }): Promise<void> {
    if (!limits.monthlyCreditPaise) return;
    const sum = await this.prisma.mapsApiCall.aggregate({
      where: { createdAt: { gte: startOfMonthIst(now) } },
      _sum: { costPaise: true },
    });
    const spent = sum._sum.costPaise ?? 0;
    const pct = Math.floor((spent / limits.monthlyCreditPaise) * 100);
    if (pct >= 80)
      await this.alert(
        'budget',
        `maps-budget:${now.toISOString().slice(0, 7)}:${pct >= 100 ? 100 : 80}`,
        {
          percent: pct >= 100 ? 100 : 80,
          spent: Math.round(spent / 100),
          credit: Math.round(limits.monthlyCreditPaise / 100),
        },
      );
  }

  private async alert(kind: 'cap' | 'budget', dedupeKey: string, params: Record<string, number>) {
    await this.notifications.notify(
      { roles: ['ADMIN'] },
      {
        type: 'maps.alert',
        titleKey: kind === 'cap' ? 'notif.maps.cap.title' : 'notif.maps.budget.title',
        bodyKey: kind === 'cap' ? 'notif.maps.cap.body' : 'notif.maps.budget.body',
        params:
          kind === 'budget'
            ? {
                percent: params['percent'] ?? 80,
                spent: params['spent'] ?? 0,
                credit: params['credit'] ?? 0,
              }
            : params,
        severity: 'WARN',
        dedupeKey,
      },
    );
  }

  /** Monthly usage for the cost report. */
  async usage(now = new Date()) {
    const rows = await this.prisma.mapsApiCall.aggregate({
      where: { createdAt: { gte: startOfMonthIst(now) } },
      _sum: { costPaise: true, elements: true },
      _count: true,
    });
    return {
      calls: rows._count,
      elements: rows._sum.elements ?? 0,
      costPaise: rows._sum.costPaise ?? 0,
    };
  }
}
