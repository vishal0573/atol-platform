import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { AGGREGATES, AggregateKey, REFRESH_ORDER } from './analytics.constants';
import { istDay } from './domain/period';

export interface RefreshResult {
  skipped: boolean;
  views: { name: string; ms: number; rows: number; ok: boolean; error?: string }[];
  totalMs: number;
}

/** Redis lock: only one refresh runs at a time across API and worker processes (TTL covers the 5-minute budget with margin). */
const LOCK_KEY = 'analytics:refresh:lock';
const LOCK_TTL_SEC = 20 * 60;

/**
 * Refreshes the analytics materialized views (ATOL-520). `REFRESH MATERIALIZED VIEW CONCURRENTLY` never blocks readers
 * and needs the unique index each view has; running it twice is harmless (idempotent), and a Redis lock makes a second
 * concurrent run skip instead of queueing. The outcome per view is stored in `analytics_refresh_state`, which the reports
 * use to compute the days since the last refresh live.
 */
@Injectable()
export class RefreshService {
  private readonly logger = new Logger(RefreshService.name);

  /** Per-process cache of `refreshed_at` for a few seconds: reports read it on every call. */
  private cache?: { at: number; map: Map<string, Date> };

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async state(): Promise<Map<string, Date>> {
    if (this.cache && Date.now() - this.cache.at < 5000) return this.cache.map;
    const rows = await this.prisma.analyticsRefreshState.findMany({
      where: { status: 'OK' },
      select: { name: true, refreshedAt: true },
    });
    const map = new Map(rows.map((r) => [r.name, r.refreshedAt]));
    this.cache = { at: Date.now(), map };
    return map;
  }

  /**
   * First IST day that must be read live for an aggregate: the day of its last successful refresh. Days before it come from
   * the materialized view. Never refreshed = `0001-01-01` (everything live, slower but correct).
   */
  async liveFrom(key: AggregateKey): Promise<string> {
    const at = (await this.state()).get(AGGREGATES[key].mv);
    return at ? istDay(at) : '0001-01-01';
  }

  async freshness(): Promise<
    { name: string; refreshedAt: string | null; ageSec: number | null }[]
  > {
    const state = await this.state();
    return REFRESH_ORDER.map((k) => {
      const at = state.get(AGGREGATES[k].mv);
      return {
        name: AGGREGATES[k].mv,
        refreshedAt: at ? at.toISOString() : null,
        ageSec: at ? Math.round((Date.now() - at.getTime()) / 1000) : null,
      };
    });
  }

  async refreshAll(): Promise<RefreshResult> {
    const started = Date.now();
    const token = `${process.pid}:${started}`;
    const got = await this.redis.cache.set(LOCK_KEY, token, 'EX', LOCK_TTL_SEC, 'NX');
    if (got !== 'OK') return { skipped: true, views: [], totalMs: 0 };
    const views: RefreshResult['views'] = [];
    try {
      for (const k of REFRESH_ORDER) {
        const name = AGGREGATES[k].mv;
        const t = Date.now();
        try {
          await this.prisma.$executeRaw(
            Prisma.sql`REFRESH MATERIALIZED VIEW CONCURRENTLY ${Prisma.raw(`"${name}"`)}`,
          );
          const [cnt] = await this.prisma.$queryRaw<{ n: number }[]>(
            Prisma.sql`SELECT count(*)::int AS n FROM ${Prisma.raw(`"${name}"`)}`,
          );
          const n = cnt?.n ?? 0;
          const ms = Date.now() - t;
          await this.prisma.analyticsRefreshState.upsert({
            where: { name },
            create: { name, refreshedAt: new Date(t), durationMs: ms, rowCount: n },
            update: {
              refreshedAt: new Date(t),
              durationMs: ms,
              rowCount: n,
              status: 'OK',
              error: null,
            },
          });
          views.push({ name, ms, rows: n, ok: true });
        } catch (e) {
          const error = String(e instanceof Error ? e.message : e).slice(0, 480);
          this.logger.error(`Refresh of ${name} failed: ${error}`);
          await this.prisma.analyticsRefreshState
            .upsert({
              where: { name },
              create: { name, refreshedAt: new Date(0), status: 'FAILED', error },
              update: { status: 'FAILED', error },
            })
            .catch(() => undefined);
          views.push({ name, ms: Date.now() - t, rows: 0, ok: false, error });
        }
      }
    } finally {
      if ((await this.redis.cache.get(LOCK_KEY).catch(() => null)) === token)
        await this.redis.cache.del(LOCK_KEY).catch(() => undefined);
      this.cache = undefined;
    }
    const totalMs = Date.now() - started;
    this.logger.log(
      `Analytics refresh ${views.every((v) => v.ok) ? 'done' : 'finished with errors'} in ${totalMs} ms (${views
        .map((v) => `${v.name} ${v.ms} ms`)
        .join(', ')})`,
    );
    return { skipped: false, views, totalMs };
  }
}
