import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { ScopeRule } from '../../common/scope/scope.rules';
import { ScopeService } from '../../common/scope/scope.service';
import { plain } from '../requirements/plain';
import { Benchmark, RateSample, computeBenchmark, historyFloor } from './domain/benchmark';
import type { BenchmarkQueryDto, RateHistoryQueryDto } from './dto/rates.dto';

const SAMPLE_CAP = 20_000;
/** Same basis as rate analysis: a history row belongs to the branch that placed it (OWN scope: the placement owner). */
const HISTORY_SCOPE: ScopeRule = { branch: 'branchId', owner: 'placement.ownerId' };
/**
 * Benchmarks change only when a placement completes, yet every quote grid read (100 open grids re-read on each new
 * quote in the load test) and every quote write recomputed one from up to 13 months of rate history. A short
 * per-process cache with in-flight sharing removes that; a completion in this process clears it at once.
 */
const BENCHMARK_TTL_MS = 30_000;
const BENCHMARK_CACHE_MAX = 2_000;

export interface CompletedLine {
  id: string;
  source: 'OWN_FLEET' | 'OWNER' | 'BROKER' | 'BROKER_OWNER';
  vendorId: string | null;
  ratePaise: bigint | null;
  confirmedAt: Date | null;
  status: string;
}

/**
 * Rate history and benchmarks (M09). `rate_history` holds completed placements only, one row per vehicle line
 * (written when a placement completes), so every benchmark is built from what ATOL actually paid.
 */
@Injectable()
export class RatesService {
  private readonly benchmarkCache = new Map<string, { at: number; value: Promise<Benchmark> }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /**
   * Writes one `rate_history` row per CONFIRMED line of a placement that is completing, inside the caller's
   * transaction. Idempotent per allocation line. Own-fleet lines are stored flagged internal (excluded from market
   * benchmarks by default, R-47).
   */
  async recordCompletion(
    tx: Prisma.TransactionClient,
    p: {
      id: string;
      branchId: string;
      clientId: string;
      routeId: string;
      vehicleTypeId: string;
      loadType?: 'FTL' | 'PART_LOAD';
    },
    lines: readonly CompletedLine[],
    at: Date = new Date(),
  ): Promise<number> {
    const rows = lines.filter((l) => l.status === 'CONFIRMED' && l.ratePaise !== null);
    if (!rows.length) return 0;
    const existing = await tx.rateHistory.findMany({
      where: { allocationId: { in: rows.map((l) => l.id) } },
      select: { allocationId: true },
    });
    const done = new Set(existing.map((e) => e.allocationId));
    const fresh = rows.filter((l) => !done.has(l.id));
    if (!fresh.length) return 0;
    this.benchmarkCache.clear();
    await tx.rateHistory.createMany({
      data: fresh.map((l) => ({
        placedAt: l.confirmedAt ?? at,
        placementId: p.id,
        allocationId: l.id,
        routeId: p.routeId,
        vehicleTypeId: p.vehicleTypeId,
        loadType: p.loadType ?? 'FTL',
        vendorId: l.vendorId,
        branchId: p.branchId,
        clientId: p.clientId,
        ratePaise: l.ratePaise as bigint,
        qty: 1,
        sourceVehicle: l.source === 'OWN_FLEET' ? ('OWN' as const) : l.source,
        isInternal: l.source === 'OWN_FLEET',
      })),
    });
    return fresh.length;
  }

  /** Benchmark for a route and vehicle type; an explicit empty state (`empty: true`) when nothing was ever placed. */
  async benchmark(
    routeId: string,
    vehicleTypeId: string,
    opts: { includeInternal?: boolean; now?: Date } = {},
  ): Promise<Benchmark> {
    // an explicit `now` (tests, back-dated reads) is never cached
    if (opts.now) return this.computeBenchmarkFor(routeId, vehicleTypeId, opts);
    const key = `${benchmarkKey(routeId, vehicleTypeId)}:${opts.includeInternal ? 1 : 0}`;
    const hit = this.benchmarkCache.get(key);
    if (hit && Date.now() - hit.at < BENCHMARK_TTL_MS) return hit.value;
    const value = this.computeBenchmarkFor(routeId, vehicleTypeId, opts);
    if (this.benchmarkCache.size >= BENCHMARK_CACHE_MAX) this.benchmarkCache.clear();
    this.benchmarkCache.set(key, { at: Date.now(), value });
    value.catch(() => this.benchmarkCache.delete(key));
    return value;
  }

  private async computeBenchmarkFor(
    routeId: string,
    vehicleTypeId: string,
    opts: { includeInternal?: boolean; now?: Date },
  ): Promise<Benchmark> {
    const now = opts.now ?? new Date();
    const includeInternal = !!opts.includeInternal;
    const base: Prisma.RateHistoryWhereInput = {
      routeId,
      vehicleTypeId,
      ...(includeInternal ? {} : { isInternal: false }),
    };
    const [rows, last] = await Promise.all([
      this.prisma.rateHistory.findMany({
        where: { ...base, placedAt: { gte: historyFloor(now), lte: now } },
        select: { ratePaise: true, placedAt: true },
        orderBy: { placedAt: 'desc' },
        take: SAMPLE_CAP,
      }),
      this.prisma.rateHistory.findFirst({
        where: { ...base, placedAt: { lte: now } },
        orderBy: { placedAt: 'desc' },
        select: { ratePaise: true, placedAt: true },
      }),
    ]);
    const toSample = (r: { ratePaise: bigint; placedAt: Date }): RateSample => ({
      ratePaise: Number(r.ratePaise),
      placedAt: r.placedAt,
    });
    return computeBenchmark(
      { routeId, vehicleTypeId, includesInternal: includeInternal },
      rows.map(toSample),
      last ? toSample(last) : null,
      now,
    );
  }

  /** Benchmarks for several pairs in one pass (grid): each distinct pair is computed once. */
  async benchmarkMany(
    pairs: readonly { routeId: string; vehicleTypeId: string }[],
    now?: Date,
  ): Promise<Map<string, Benchmark>> {
    const distinct = new Map<string, { routeId: string; vehicleTypeId: string }>();
    for (const p of pairs) distinct.set(benchmarkKey(p.routeId, p.vehicleTypeId), p);
    // distinct pairs are independent: read them together (this was one pair at a time)
    const entries = await Promise.all(
      [...distinct].map(
        async ([key, p]) =>
          [key, await this.benchmark(p.routeId, p.vehicleTypeId, now ? { now } : {})] as const,
      ),
    );
    return new Map(entries);
  }

  async benchmarkFor(q: BenchmarkQueryDto): Promise<Benchmark> {
    return plain(
      await this.benchmark(q.routeId, q.vehicleTypeId, { includeInternal: q.includeInternal }),
    );
  }

  /** Rows are inside the caller's data scope; benchmarks stay company-wide aggregates (no row or vendor is exposed). */
  async history(q: RateHistoryQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const filters: Prisma.RateHistoryWhereInput = {
      ...(q.routeId ? { routeId: q.routeId } : {}),
      ...(q.vehicleTypeId ? { vehicleTypeId: q.vehicleTypeId } : {}),
      ...(q.vendorId ? { vendorId: q.vendorId } : {}),
      ...(q.sourceVehicle ? { sourceVehicle: q.sourceVehicle } : {}),
      ...(q.includeInternal || q.sourceVehicle === 'OWN' ? {} : { isInternal: false }),
      ...(q.from || q.to
        ? {
            placedAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
    };
    const where = await this.scope.scoped<Prisma.RateHistoryWhereInput>(
      user,
      HISTORY_SCOPE,
      filters,
    );
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.rateHistory.findMany({
        where,
        orderBy: { placedAt: 'desc' },
        ...toSkipTake(q),
        select: {
          id: true,
          placedAt: true,
          ratePaise: true,
          qty: true,
          sourceVehicle: true,
          isInternal: true,
          route: {
            select: {
              id: true,
              origin: { select: { name: true } },
              destination: { select: { name: true } },
            },
          },
          vehicleType: { select: { id: true, name: true } },
          vendor: { select: { id: true, firm: true } },
          placement: { select: { id: true, number: true } },
        },
      }),
      this.prisma.rateHistory.count({ where }),
    ]);
    return toPage(plain(rows), total, q);
  }
}

export const benchmarkKey = (routeId: string, vehicleTypeId: string): string =>
  `${routeId}:${vehicleTypeId}`;
