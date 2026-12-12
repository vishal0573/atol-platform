import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { ScopeService } from '../../common/scope';
import { round1 } from '../analytics/domain/kpi';
import {
  addDays,
  dayStart,
  istDay,
  monthStart,
  nextMonthStart,
  resolvePeriod,
} from '../analytics/domain/period';
import {
  DEFAULT_WEIGHTS,
  SCORE_MEASURES,
  ScoreSubjectKey,
  ScoreWeights,
} from '../config/analytics-settings';
import { SettingsService } from '../config/settings.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import type {
  InactiveBrokersQueryDto,
  LeaderboardQueryDto,
  LeagueQueryDto,
  ScorecardDetailQueryDto,
  ScorecardListQueryDto,
  ScorePeriodDto,
  SetScoreWeightsDto,
} from './dto/scorecards.dto';
import {
  EMPTY_VENDOR,
  EMPTY_WORK,
  Rankable,
  VendorCounts,
  WorkCounts,
  composite,
  rankSubjects,
  rollUp,
  vendorMeasures,
  vendorVolume,
  workMeasures,
  workVolume,
} from './domain/formula';
import { ScoreQueries } from './score.queries';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

export type SubjectType = 'EMPLOYEE' | 'BRANCH' | 'VENDOR';
export type SnapshotPeriod = 'DAY' | 'WEEK' | 'MONTH';

const KEY: Record<SubjectType, ScoreSubjectKey> = {
  EMPLOYEE: 'employee',
  BRANCH: 'branch',
  VENDOR: 'vendor',
};

export interface ScorePeriod {
  type: SnapshotPeriod | 'CUSTOM';
  /** First and last IST day (included). */
  start: string;
  end: string;
  fromTs: Date;
  toTs: Date;
}

export interface ComputedScore {
  subjectType: SubjectType;
  subjectId: string;
  score: number | null;
  sampleSize: number;
  volume: number;
  rank: number | null;
  metrics: Record<string, unknown>;
}

interface Label {
  name: string;
  code?: string | null;
  branchId?: string | null;
  status?: string;
}

const mondayOf = (day: string): string => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
};

/** A stored period containing `anchor` (IST day): the day, the week from Monday or the calendar month. */
export function snapshotPeriod(type: SnapshotPeriod, anchor: string): ScorePeriod {
  let start = anchor;
  let end = anchor;
  if (type === 'WEEK') {
    start = mondayOf(anchor);
    end = addDays(start, 6);
  } else if (type === 'MONTH') {
    start = monthStart(anchor);
    end = addDays(nextMonthStart(anchor), -1);
  }
  return { type, start, end, fromTs: dayStart(start), toTs: dayStart(addDays(end, 1)) };
}

const pctOrNull = (part: number, whole: number): number | null =>
  whole > 0 ? round1((part / whole) * 100) : null;

interface Built {
  score: number | null;
  metrics: Record<string, unknown>;
  volume: number;
}

/** Raw employee / branch counts as the readable metrics block (counts always sit beside the percentages). */
export function workMetrics(c: WorkCounts, weights: ScoreWeights, lowVolumeTasks: number): Built {
  const values = workMeasures(c);
  const result = composite(weights, values);
  const volume = workVolume(c);
  return {
    score: result.score,
    volume,
    metrics: {
      tasks: {
        handled: c.tasks,
        ackEligible: c.ackEligible,
        ackOnTime: c.ackOnTime,
        ackOnTimePct: pctOrNull(c.ackOnTime, c.ackEligible),
        medianAckSec: c.medianAckSec === null ? null : Math.round(c.medianAckSec),
        breaches: c.breaches,
        breachPct: pctOrNull(c.breaches, c.tasks),
        escalations: c.escalations,
        pausedSec: c.pausedSec,
      },
      requirements: {
        total: c.requirements,
        quoted3Plus: c.quoted3Plus,
        quoteCollectionPct: pctOrNull(c.quoted3Plus, c.requirements),
        brokersPerRequirement: c.requirements ? round1(c.brokersContacted / c.requirements) : null,
      },
      placements: {
        placed: c.placed,
        partial: c.partial,
        failed: c.failed,
        successPct: pctOrNull(c.placed, c.placed + c.partial + c.failed),
      },
      enquiries: {
        received: c.enquiriesReceived,
        withFirstQuote: c.goodRate,
        rateSentInTime: c.rateSentInTime,
        rateSentInTimePct: pctOrNull(c.rateSentInTime, c.goodRate),
        converted: c.converted,
        lost: c.lost,
      },
      rating: { n: c.ratingN, avg: c.ratingN ? round1(c.ratingSum / c.ratingN) : null },
      values,
      weights,
      effectiveWeights: result.effectiveWeights,
      lowVolume: c.tasks < lowVolumeTasks,
      noActivity: volume === 0,
      excluded: { pausedSec: c.pausedSec },
    },
  };
}

export function vendorMetrics(c: VendorCounts, weights: ScoreWeights): Built {
  const values = vendorMeasures(c);
  const result = composite(weights, values);
  const volume = vendorVolume(c);
  return {
    score: result.score,
    volume,
    metrics: {
      requirements: {
        received: c.received,
        quoted: c.quoted,
        quotedPct: pctOrNull(c.quoted, c.received),
        ignored: c.received - c.quoted,
        ignoredPct: pctOrNull(c.received - c.quoted, c.received),
      },
      responseTime: {
        medianSec: c.medianResponseSec === null ? null : Math.round(c.medianResponseSec),
      },
      placements: {
        trips: c.trips,
        completed: c.completed,
        backedOut: c.backedOut,
        cancelledAfterConfirmation: c.backedOutAfterConfirm,
        reliabilityPct: pctOrNull(c.trips, c.trips + c.backedOut),
      },
      price: {
        comparable: c.comparable,
        competitive: c.competitive,
        competitivePct: pctOrNull(c.competitive, c.comparable),
      },
      rating: { n: c.ratingN, avg: c.ratingN ? round1(c.ratingSum / c.ratingN) : null },
      values,
      weights,
      effectiveWeights: result.effectiveWeights,
      noActivity: volume === 0,
    },
  };
}

const SNAP_SELECT = {
  subjectType: true,
  subjectId: true,
  periodType: true,
  periodStart: true,
  score: true,
  rank: true,
  sampleSize: true,
  metrics: true,
  updatedAt: true,
} satisfies Prisma.ScorecardSelect;

const scoredOf = (metrics: unknown): boolean => (metrics as { scored?: boolean }).scored !== false;

/**
 * Employee, branch and broker scorecards (M10, ATOL-601 / 602). Formula in `domain/formula.ts` and
 * docs/product/modules/M10 section 8. Snapshots are written by the nightly job (previous day, current week and month to
 * yesterday), custom periods and refreshes are computed on demand. Every read applies the viewer's data scope.
 */
@Injectable()
export class ScorecardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queries: ScoreQueries,
    private readonly settings: SettingsService,
    private readonly scope: ScopeService,
    private readonly redis: RedisService,
    private readonly blacklist: BlacklistLookupService,
  ) {}

  // ------------------------------------------------------------------ weights (US-M10-09)

  async weights(subject: ScoreSubjectKey): Promise<ScoreWeights> {
    const stored = (await this.settings.get(`scores.weights.${subject}`)) as ScoreWeights;
    return { ...DEFAULT_WEIGHTS[subject], ...stored };
  }

  async config() {
    return {
      weights: {
        employee: await this.weights('employee'),
        branch: await this.weights('branch'),
        vendor: await this.weights('vendor'),
      },
      measures: SCORE_MEASURES,
      defaults: DEFAULT_WEIGHTS,
      inactiveAfterDays: await this.settings.get('scores.inactiveAfterDays'),
      lowVolumeTasks: await this.settings.get('scores.lowVolumeTasks'),
      leaderboardMinTrips: await this.settings.get('scores.leaderboardMinTrips'),
    };
  }

  async setWeights(actor: AuthUser, dto: SetScoreWeightsDto) {
    const allowed = new Set<string>(SCORE_MEASURES[dto.subject]);
    const errors: { field: string; code: string; params?: Record<string, unknown> }[] = [];
    for (const k of Object.keys(dto.weights))
      if (!allowed.has(k)) errors.push({ field: `weights.${k}`, code: 'ENUM' });
    for (const k of allowed) {
      const v = dto.weights[k];
      if (!Number.isInteger(v) || (v as number) < 0)
        errors.push({ field: `weights.${k}`, code: 'REQUIRED' });
    }
    if (!errors.length) {
      const total = Object.values(dto.weights).reduce((a, b) => a + b, 0);
      if (total !== 100)
        errors.push({ field: 'weights', code: 'INVALID_RANGE', params: { total } });
    }
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });
    await this.settings.set(actor, `scores.weights.${dto.subject}`, dto.weights, {
      scope: 'GLOBAL',
    });
    return this.config();
  }

  // ------------------------------------------------------------------ computing

  /** Computes every subject of a type for the period (or only `ids`), ranked when the whole set was computed. */
  async compute(
    subject: SubjectType,
    fromTs: Date,
    toTs: Date,
    ids?: string[],
  ): Promise<ComputedScore[]> {
    const weights = await this.weights(KEY[subject]);
    const low = await this.settings.get('scores.lowVolumeTasks');
    const out: Omit<ComputedScore, 'rank'>[] = [];
    const push = (id: string, m: Built) =>
      out.push({
        subjectType: subject,
        subjectId: id,
        score: m.volume === 0 ? null : m.score,
        sampleSize: m.volume,
        volume: m.volume,
        metrics: m.metrics,
      });
    if (subject === 'VENDOR') {
      const counts = await this.queries.vendors({ from: fromTs, to: toTs, ids });
      for (const id of ids ?? []) if (!counts.has(id)) counts.set(id, { ...EMPTY_VENDOR });
      for (const [id, c] of counts) push(id, vendorMetrics(c, weights));
    } else {
      const by = subject === 'EMPLOYEE' ? 'employee' : 'branch';
      const counts = await this.queries.work(by, { from: fromTs, to: toTs, ids });
      if (subject === 'BRANCH') {
        // every branch is listed; one without activity shows "No activity" and is not ranked (US-M10-02.4)
        const all =
          ids ??
          (
            await this.prisma.branch.findMany({ where: { isActive: true }, select: { id: true } })
          ).map((b) => b.id);
        for (const id of all) if (!counts.has(id)) counts.set(id, { ...EMPTY_WORK });
      } else for (const id of ids ?? []) if (!counts.has(id)) counts.set(id, { ...EMPTY_WORK });
      for (const [id, c] of counts) push(id, workMetrics(c, weights, low));
    }
    const ranks = ids
      ? new Map<string, number | null>()
      : rankSubjects(
          out.map((o): Rankable => ({ id: o.subjectId, score: o.score, volume: o.volume })),
        );
    return out.map((o) => ({ ...o, rank: ranks.get(o.subjectId) ?? null }));
  }

  private async persist(
    rows: ComputedScore[],
    period: ScorePeriod,
    keepRank: boolean,
  ): Promise<void> {
    if (period.type === 'CUSTOM') return;
    const periodStart = new Date(`${period.start}T00:00:00Z`);
    for (let i = 0; i < rows.length; i += 200) {
      await this.prisma.$transaction(
        rows.slice(i, i + 200).map((r) => {
          const metrics = { ...r.metrics, scored: r.score !== null } as Prisma.InputJsonValue;
          return this.prisma.scorecard.upsert({
            where: {
              subjectType_subjectId_periodType_periodStart: {
                subjectType: r.subjectType,
                subjectId: r.subjectId,
                periodType: period.type as SnapshotPeriod,
                periodStart,
              },
            },
            create: {
              subjectType: r.subjectType,
              subjectId: r.subjectId,
              periodType: period.type as SnapshotPeriod,
              periodStart,
              score: r.score ?? 0,
              rank: r.rank,
              sampleSize: r.sampleSize,
              metrics,
            },
            update: {
              score: r.score ?? 0,
              ...(keepRank ? {} : { rank: r.rank }),
              sampleSize: r.sampleSize,
              metrics,
            },
          });
        }),
      );
    }
  }

  /**
   * The nightly job (US-M10-08.1): snapshots for the day `day` (default yesterday), the week and the month it belongs
   * to (computed up to the end of that period, so a running week or month is refreshed every night). Idempotent: the
   * snapshot key is (subject, period type, period start). A Redis lock stops two nodes from computing at once.
   */
  async nightly(
    now: Date = new Date(),
    day?: string,
  ): Promise<{ skipped?: boolean; written: number }> {
    const lock = await this.redis.cache
      .set('locks:scorecards', '1', 'EX', 1800, 'NX')
      .catch(() => 'OK');
    if (lock !== 'OK') return { skipped: true, written: 0 };
    try {
      const target = day ?? addDays(istDay(now), -1);
      let written = 0;
      for (const type of ['DAY', 'WEEK', 'MONTH'] as const) {
        const period = snapshotPeriod(type, target);
        for (const subject of ['EMPLOYEE', 'BRANCH', 'VENDOR'] as const) {
          const rows = await this.compute(subject, period.fromTs, period.toTs);
          await this.persist(rows, period, false);
          written += rows.length;
        }
      }
      await this.syncVendorScores(snapshotPeriod('MONTH', target));
      return { written };
    } finally {
      await this.redis.cache.del('locks:scorecards').catch(() => undefined);
    }
  }

  /** The vendor master carries the latest monthly score for matching and the finder reliability figure (US-M10-10). */
  private async syncVendorScores(month: ScorePeriod): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE vendors v SET score = s.score
      FROM scorecards s
      WHERE s.subject_type = 'VENDOR' AND s.subject_id = v.id AND s.period_type = 'MONTH'
        AND s.period_start = ${month.start}::date AND (s.metrics ->> 'scored')::boolean IS TRUE`;
  }

  // ------------------------------------------------------------------ reading

  periodOf(q: ScorePeriodDto, now: Date = new Date()): ScorePeriod {
    if (q.from || q.to) {
      const { period, problems } = resolvePeriod({ from: q.from, to: q.to }, now);
      if (problems.length)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: problems.map((p) => ({ field: p.field, code: p.code })),
        });
      return {
        type: 'CUSTOM',
        start: period.from,
        end: period.to,
        fromTs: period.fromTs,
        toTs: period.toTs,
      };
    }
    return snapshotPeriod(q.periodType ?? 'MONTH', q.periodStart ?? istDay(now));
  }

  /** Ids of the subjects the viewer may see (`null` = all). Partners see only themselves. */
  async visibleIds(user: AuthUser, subject: SubjectType): Promise<string[] | null> {
    if (user.type === 'VENDOR') {
      if (subject !== 'VENDOR' || !user.vendorId) return [];
      return [user.vendorId];
    }
    if (subject === 'VENDOR') return null;
    if (user.scope.company) return null;
    if (subject === 'BRANCH') {
      const where = await this.scope.scoped(user, 'Branch');
      return (await this.prisma.branch.findMany({ where, select: { id: true } })).map((r) => r.id);
    }
    const where = await this.scope.scoped(user, 'Employee');
    return (await this.prisma.employee.findMany({ where, select: { id: true } })).map((r) => r.id);
  }

  private async snapshotRows(
    subject: SubjectType,
    period: ScorePeriod,
    ids: string[] | null,
  ): Promise<{ rows: ComputedScore[]; asOf: Date | null; source: 'SNAPSHOT' | 'LIVE' }> {
    if (period.type !== 'CUSTOM') {
      const periodStart = new Date(`${period.start}T00:00:00Z`);
      const any = await this.prisma.scorecard.count({
        where: { subjectType: subject, periodType: period.type, periodStart },
        take: 1,
      });
      if (any > 0) {
        const stored = await this.prisma.scorecard.findMany({
          take: REPORT_ROW_CAP,
          where: {
            subjectType: subject,
            periodType: period.type,
            periodStart,
            ...(ids ? { subjectId: { in: ids } } : {}),
          },
          select: SNAP_SELECT,
        });
        const asOf = stored.reduce<Date | null>(
          (a, r) => (!a || r.updatedAt > a ? r.updatedAt : a),
          null,
        );
        return {
          rows: stored.map((r) => ({
            subjectType: subject,
            subjectId: r.subjectId,
            score: scoredOf(r.metrics) ? Number(r.score) : null,
            sampleSize: r.sampleSize,
            volume: r.sampleSize,
            rank: r.rank,
            metrics: r.metrics as Record<string, unknown>,
          })),
          asOf,
          source: 'SNAPSHOT',
        };
      }
    }
    // no snapshot (custom period, or the job has not run for it yet): computed on demand
    const all = await this.compute(subject, period.fromTs, period.toTs);
    const idSet = ids ? new Set(ids) : null;
    return {
      rows: idSet ? all.filter((r) => idSet.has(r.subjectId)) : all,
      asOf: new Date(),
      source: 'LIVE',
    };
  }

  private async labels(subject: SubjectType, ids: string[]): Promise<Map<string, Label>> {
    if (!ids.length) return new Map();
    if (subject === 'BRANCH') {
      const rows = await this.prisma.branch.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, code: true },
      });
      return new Map(rows.map((r) => [r.id, { name: r.name, code: r.code }]));
    }
    if (subject === 'EMPLOYEE') {
      const rows = await this.prisma.employee.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, code: true, homeBranchId: true },
      });
      return new Map(
        rows.map((r) => [r.id, { name: r.name, code: r.code, branchId: r.homeBranchId }]),
      );
    }
    const rows = await this.prisma.vendor.findMany({
      where: { id: { in: ids } },
      select: { id: true, firm: true, code: true, status: true },
    });
    return new Map(rows.map((r) => [r.id, { name: r.firm, code: r.code, status: r.status }]));
  }

  private present(r: ComputedScore, label?: Label) {
    const m = r.metrics as { noActivity?: boolean; lowVolume?: boolean };
    return {
      subjectType: r.subjectType,
      subjectId: r.subjectId,
      name: label?.name ?? null,
      code: label?.code ?? null,
      branchId: label?.branchId ?? null,
      status: label?.status ?? null,
      score: r.score,
      rank: r.rank,
      sampleSize: r.sampleSize,
      noActivity: m.noActivity === true,
      lowVolume: m.lowVolume === true,
      metrics: r.metrics,
    };
  }

  async list(user: AuthUser, q: ScorecardListQueryDto) {
    const subject = q.subjectType as SubjectType;
    if (user.type === 'VENDOR' && subject !== 'VENDOR') throw new AppException('FORBIDDEN');
    const period = this.periodOf(q);
    let ids = await this.visibleIds(user, subject);
    if (q.branchId && subject === 'EMPLOYEE') {
      const inBranch = (
        await this.prisma.employee.findMany({
          where: { homeBranchId: q.branchId },
          select: { id: true },
        })
      ).map((e) => e.id);
      ids = ids ? ids.filter((i) => inBranch.includes(i)) : inBranch;
    }
    if (q.branchId && subject === 'BRANCH')
      ids = ids ? ids.filter((i) => i === q.branchId) : [q.branchId];
    const { rows, asOf, source } = await this.snapshotRows(subject, period, ids);
    const labels = await this.labels(
      subject,
      rows.map((r) => r.subjectId),
    );
    const needle = q.q?.trim().toLowerCase();
    const name = (id: string) => labels.get(id)?.name ?? '';
    const filtered = rows
      .filter((r) => !needle || name(r.subjectId).toLowerCase().includes(needle))
      .sort(
        (a, b) =>
          (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER) ||
          name(a.subjectId).localeCompare(name(b.subjectId)),
      );
    const start = (q.page - 1) * q.pageSize;
    const data = filtered
      .slice(start, start + q.pageSize)
      .map((r) => this.present(r, labels.get(r.subjectId)));
    return {
      ...(toPage(data, filtered.length, q) as Page<unknown>),
      period: { type: period.type, start: period.start, end: period.end },
      asOf,
      source,
    };
  }

  private assertVisible(ids: string[] | null, id: string): void {
    if (ids && !ids.includes(id)) throw new AppException('NOT_FOUND');
  }

  /**
   * Broker scorecards follow the data scope (doc 03 section 4.4: "Y (branch)"): a vendor is in a branch's scope when it
   * was onboarded there or has dealt with the branch (requirement recipient, quote or placed rate), the same test as
   * the inactive-brokers list. `visibleIds` stays open for vendors because the league table ranks them company-wide;
   * a by-id read or refresh must not (ATOL-641).
   */
  private async assertVendorInScope(
    user: AuthUser,
    subject: SubjectType,
    id: string,
  ): Promise<void> {
    if (subject !== 'VENDOR' || user.type !== 'STAFF' || user.scope.company) return;
    const ids = user.scope.branchIds;
    if (ids.length) {
      const hit = await this.prisma.$queryRaw<{ ok: number }[]>(Prisma.sql`
        SELECT 1 AS ok FROM vendors v
        WHERE v.id = ${id}::uuid AND (
          v.onboarding_branch_id = ANY(${ids}::uuid[])
          OR EXISTS (SELECT 1 FROM rate_history h WHERE h.vendor_id = v.id AND h.branch_id = ANY(${ids}::uuid[]))
          OR EXISTS (
            SELECT 1 FROM requirement_recipients rr
            LEFT JOIN placements p ON p.id = rr.placement_id
            LEFT JOIN enquiries e ON e.id = rr.enquiry_id
            WHERE rr.vendor_id = v.id AND (p.branch_id = ANY(${ids}::uuid[]) OR e.branch_id = ANY(${ids}::uuid[])))
          OR EXISTS (
            SELECT 1 FROM quotes q
            LEFT JOIN placements p ON p.id = q.placement_id
            LEFT JOIN enquiries e ON e.id = q.enquiry_id
            WHERE q.vendor_id = v.id AND (p.branch_id = ANY(${ids}::uuid[]) OR e.branch_id = ANY(${ids}::uuid[]))))
        LIMIT 1`);
      if (hit.length) return;
    }
    throw new AppException('NOT_FOUND');
  }

  /** One scorecard with its trend (the stored periods up to it, newest first). */
  async detail(user: AuthUser, subject: SubjectType, id: string, q: ScorecardDetailQueryDto) {
    if (user.type === 'VENDOR' && !(subject === 'VENDOR' && id === user.vendorId))
      throw new AppException('NOT_FOUND');
    this.assertVisible(await this.visibleIds(user, subject), id);
    await this.assertVendorInScope(user, subject, id);
    const exists =
      subject === 'BRANCH'
        ? await this.prisma.branch.findUnique({ where: { id }, select: { id: true } })
        : subject === 'EMPLOYEE'
          ? await this.prisma.employee.findUnique({ where: { id }, select: { id: true } })
          : await this.prisma.vendor.findFirst({
              where: { id, deletedAt: null },
              select: { id: true },
            });
    if (!exists) throw new AppException('NOT_FOUND');
    const period = this.periodOf(q);
    let row: ComputedScore | undefined;
    let asOf: Date | null = null;
    let source: 'SNAPSHOT' | 'LIVE' = 'LIVE';
    if (period.type !== 'CUSTOM') {
      const snap = await this.prisma.scorecard.findUnique({
        where: {
          subjectType_subjectId_periodType_periodStart: {
            subjectType: subject,
            subjectId: id,
            periodType: period.type,
            periodStart: new Date(`${period.start}T00:00:00Z`),
          },
        },
        select: SNAP_SELECT,
      });
      if (snap) {
        row = {
          subjectType: subject,
          subjectId: id,
          score: scoredOf(snap.metrics) ? Number(snap.score) : null,
          sampleSize: snap.sampleSize,
          volume: snap.sampleSize,
          rank: snap.rank,
          metrics: snap.metrics as Record<string, unknown>,
        };
        asOf = snap.updatedAt;
        source = 'SNAPSHOT';
      }
    }
    if (!row) {
      row = (await this.compute(subject, period.fromTs, period.toTs, [id]))[0] as ComputedScore;
      asOf = new Date();
    }
    const trend =
      period.type === 'CUSTOM'
        ? []
        : (
            await this.prisma.scorecard.findMany({
              where: {
                subjectType: subject,
                subjectId: id,
                periodType: period.type,
                periodStart: { lte: new Date(`${period.start}T00:00:00Z`) },
              },
              orderBy: { periodStart: 'desc' },
              take: q.history ?? 12,
              select: {
                periodStart: true,
                score: true,
                rank: true,
                sampleSize: true,
                metrics: true,
              },
            })
          ).map((t) => ({
            periodStart: t.periodStart.toISOString().slice(0, 10),
            score: scoredOf(t.metrics) ? Number(t.score) : null,
            rank: t.rank,
            sampleSize: t.sampleSize,
          }));
    const label = (await this.labels(subject, [id])).get(id);
    const excluded = (row.metrics as { excluded?: { pausedSec?: number } }).excluded;
    const base = {
      ...this.present(row, label),
      period: { type: period.type, start: period.start, end: period.end },
      asOf,
      source,
      trend,
      /** Time left out of the figures (US-M10-04.4): task pauses are subtracted from acknowledgement times. */
      footnote: { pausedSecExcluded: Number(excluded?.pausedSec ?? 0) },
    };
    if (subject !== 'VENDOR') return base;
    const vendor = await this.prisma.vendor.findUniqueOrThrow({
      where: { id },
      select: { type: true, status: true, appStatus: true, lastActivityAt: true },
    });
    const blocked = await this.blacklist.blockedIds(['VENDOR', 'OWNER'], [id]);
    const blacklisted = vendor.status === 'BLACKLISTED' || blocked.has(id);
    let blacklistReason: string | null = null;
    if (blacklisted && user.permissions.has('blacklist.view')) {
      const e = await this.prisma.blacklistEntry.findFirst({
        where: { entityId: id, entityType: { in: ['VENDOR', 'OWNER'] }, active: true },
        orderBy: { createdAt: 'desc' },
        select: { reason: { select: { code: true, label: true } } },
      });
      blacklistReason = e?.reason.label ?? e?.reason.code ?? null;
    }
    return {
      ...base,
      vendor: {
        type: vendor.type,
        status: vendor.status,
        appOrPhoneOnly: vendor.appStatus === 'ACTIVE' ? 'APP' : 'PHONE_ONLY',
        lastActivityAt: vendor.lastActivityAt,
        blacklisted,
        blacklistReason,
      },
    };
  }

  /** On-demand recompute of one entity (US-M10-08.2): once a minute per user, and the stored snapshot is updated. */
  async refreshOne(user: AuthUser, subject: SubjectType, id: string, q: ScorePeriodDto) {
    this.assertVisible(await this.visibleIds(user, subject), id);
    await this.assertVendorInScope(user, subject, id);
    const ok = await this.redis.cache
      .set(`scores:refresh:${user.id}`, '1', 'EX', 60, 'NX')
      .catch(() => 'OK');
    if (ok !== 'OK') throw new AppException('RATE_LIMITED', { retryAfterSec: 60 });
    const period = this.periodOf(q);
    const rows = await this.compute(subject, period.fromTs, period.toTs, [id]);
    await this.persist(rows, period, true);
    return this.detail(user, subject, id, q);
  }

  // ------------------------------------------------------------------ league tables (ATOL-602)

  async league(user: AuthUser, q: LeagueQueryDto) {
    const level = q.level ?? 'branch';
    const period = this.periodOf(q);
    const subject: SubjectType = level === 'employee' ? 'EMPLOYEE' : 'BRANCH';
    const ids = await this.visibleIds(user, subject);
    const { rows, asOf, source } = await this.snapshotRows(subject, period, ids);
    const labels = await this.labels(
      subject,
      rows.map((r) => r.subjectId),
    );
    // previous period of the same kind, for the trend arrow
    let previous = new Map<string, number | null>();
    if (period.type !== 'CUSTOM') {
      const prev = snapshotPeriod(period.type, addDays(period.start, -1));
      const prevRows = await this.prisma.scorecard.findMany({
        take: REPORT_ROW_CAP,
        where: {
          subjectType: subject,
          periodType: period.type,
          periodStart: new Date(`${prev.start}T00:00:00Z`),
          ...(ids ? { subjectId: { in: ids } } : {}),
        },
        select: { subjectId: true, score: true, metrics: true },
      });
      previous = new Map(
        prevRows.map((r) => [r.subjectId, scoredOf(r.metrics) ? Number(r.score) : null]),
      );
    }
    const arrow = (now: number | null, before: number | null | undefined) =>
      now === null || before === null || before === undefined
        ? 'none'
        : now > before
          ? 'up'
          : now < before
            ? 'down'
            : 'flat';

    interface Entry {
      id: string;
      name: string;
      score: number | null;
      sampleSize: number;
      volume: number;
      branches?: number;
      previous?: number | null;
    }
    let entries: Entry[];
    if (level === 'region' || level === 'zone') {
      const branches = await this.prisma.branch.findMany({
        where: { id: { in: rows.map((r) => r.subjectId) } },
        select: { id: true, regionId: true, zoneId: true },
      });
      const parentOf = new Map(
        branches.map((b) => [b.id, level === 'region' ? b.regionId : b.zoneId]),
      );
      const groups = new Map<string, ComputedScore[]>();
      for (const r of rows) {
        const g = parentOf.get(r.subjectId);
        if (!g) continue;
        groups.set(g, [...(groups.get(g) ?? []), r]);
      }
      const keys = [...groups.keys()];
      const parents =
        level === 'region'
          ? await this.prisma.region.findMany({
              where: { id: { in: keys } },
              select: { id: true, name: true },
            })
          : await this.prisma.zone.findMany({
              where: { id: { in: keys } },
              select: { id: true, name: true },
            });
      const names = new Map(parents.map((x) => [x.id, x.name]));
      entries = [...groups].map(([g, list]) => {
        const roll = rollUp(list.map((r) => ({ score: r.score, sampleSize: r.sampleSize })));
        const prevRoll = rollUp(
          list.map((r) => ({ score: previous.get(r.subjectId) ?? null, sampleSize: r.sampleSize })),
        );
        return {
          id: g,
          name: names.get(g) ?? g,
          score: roll.score,
          sampleSize: roll.sampleSize,
          volume: roll.sampleSize,
          branches: list.length,
          previous: prevRoll.score,
        };
      });
    } else {
      entries = rows.map((r) => ({
        id: r.subjectId,
        name: labels.get(r.subjectId)?.name ?? r.subjectId,
        score: r.score,
        sampleSize: r.sampleSize,
        volume: r.volume,
        previous: previous.get(r.subjectId),
      }));
    }
    // ranks inside what this viewer may see; ties: higher volume first (US-M10-05.4)
    const ranks = rankSubjects(
      entries.map((e) => ({ id: e.id, score: e.score, volume: e.volume })),
    );
    const big = Number.MAX_SAFE_INTEGER;
    const ordered = [...entries].sort(
      (a, b) =>
        (ranks.get(a.id) ?? big) - (ranks.get(b.id) ?? big) ||
        b.volume - a.volume ||
        a.name.localeCompare(b.name),
    );
    return {
      level,
      period: { type: period.type, start: period.start, end: period.end },
      asOf,
      source,
      data: ordered.map((e) => ({
        rank: ranks.get(e.id) ?? null,
        id: e.id,
        name: e.name,
        score: e.score,
        sampleSize: e.sampleSize,
        noActivity: e.score === null,
        trend: arrow(e.score, e.previous),
        previousScore: e.previous ?? null,
        ...(e.branches !== undefined ? { branches: e.branches } : {}),
        drill:
          level === 'region' || level === 'zone'
            ? { level: 'branch', filter: { [`${level}Id`]: e.id } }
            : { scorecard: { subjectType: subject, subjectId: e.id } },
      })),
    };
  }

  // ------------------------------------------------------------------ inactive brokers (US-M10-06 / 07)

  async inactiveBrokers(user: AuthUser, q: InactiveBrokersQueryDto) {
    if (user.type !== 'STAFF') throw new AppException('FORBIDDEN');
    const days = q.days ?? (await this.settings.get('scores.inactiveAfterDays'));
    const cutoff = new Date(Date.now() - days * 86_400_000);
    let scopeSql = Prisma.sql`TRUE`;
    if (!user.scope.company) {
      const ids = user.scope.branchIds;
      scopeSql = ids.length
        ? Prisma.sql`(v.onboarding_branch_id = ANY(${ids}::uuid[]) OR EXISTS (
            SELECT 1 FROM requirement_recipients rr
            LEFT JOIN placements p ON p.id = rr.placement_id
            LEFT JOIN enquiries e ON e.id = rr.enquiry_id
            WHERE rr.vendor_id = v.id AND (p.branch_id = ANY(${ids}::uuid[]) OR e.branch_id = ANY(${ids}::uuid[]))))`
        : Prisma.sql`FALSE`;
    }
    const like = q.q?.trim() ? `%${q.q.trim().replace(/[%_\\]/g, '\\$&')}%` : null;
    const search = like
      ? Prisma.sql`AND (v.firm ILIKE ${like} OR v.code ILIKE ${like})`
      : Prisma.empty;
    // suspended and blacklisted vendors keep their status (US-M10-06.4); new vendors are measured from activation
    const base = Prisma.sql`
      FROM (
        SELECT v.id, v.firm, v.code, v.type, v.status, v.app_status, v.onboarding_branch_id,
          (SELECT max(q.received_at) FROM quotes q WHERE q.vendor_id = v.id) AS last_quote_at,
          (SELECT max(a.created_at) FROM placement_allocations a WHERE a.vendor_id = v.id) AS last_allocation_at,
          GREATEST(
            (SELECT max(q.received_at) FROM quotes q WHERE q.vendor_id = v.id),
            (SELECT max(a.created_at) FROM placement_allocations a WHERE a.vendor_id = v.id),
            v.last_activity_at,
            COALESCE(v.approved_at, v.created_at)
          ) AS last_activity_at
        FROM vendors v
        WHERE v.deleted_at IS NULL AND v.status IN ('ACTIVE', 'INACTIVE') AND v.is_active AND ${scopeSql} ${search}
      ) v`;
    const total = (
      await this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n ${base} WHERE v.last_activity_at < ${cutoff}`
    )[0]?.n;
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT v.id::text AS id, v.firm, v.code, v.type::text AS type, v.status::text AS status,
        v.app_status::text AS app_status, v.onboarding_branch_id::text AS branch_id,
        v.last_quote_at, v.last_allocation_at, v.last_activity_at,
        (SELECT count(*) FROM quotes q WHERE q.vendor_id = v.id)::int AS quotes,
        (SELECT count(*) FROM placement_allocations a WHERE a.vendor_id = v.id AND a.status IN ('CONFIRMED','COMPLETED'))::int AS trips
      ${base} WHERE v.last_activity_at < ${cutoff}
      ORDER BY v.last_activity_at ASC, v.firm ASC
      LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`;
    const branchIds = rows.map((r) => r['branch_id']).filter((x): x is string => !!x);
    const branches = new Map(
      (
        await this.prisma.branch.findMany({
          where: { id: { in: branchIds } },
          select: { id: true, name: true },
        })
      ).map((b) => [b.id, b.name]),
    );
    const latest = await this.prisma.scorecard.findMany({
      take: REPORT_ROW_CAP,
      where: {
        subjectType: 'VENDOR',
        subjectId: { in: rows.map((r) => String(r['id'])) },
        periodType: 'MONTH',
      },
      orderBy: { periodStart: 'desc' },
      select: { subjectId: true, score: true, metrics: true },
    });
    const score = new Map<string, number | null>();
    for (const s of latest)
      if (!score.has(s.subjectId))
        score.set(s.subjectId, scoredOf(s.metrics) ? Number(s.score) : null);
    const now = Date.now();
    const data = rows.map((r) => ({
      vendorId: String(r['id']),
      firm: r['firm'],
      code: r['code'],
      type: r['type'],
      status: r['status'],
      appOrPhoneOnly: r['app_status'] === 'ACTIVE' ? 'APP' : 'PHONE_ONLY',
      onboardingBranch: r['branch_id']
        ? { id: r['branch_id'], name: branches.get(String(r['branch_id'])) ?? null }
        : null,
      lastQuoteAt: r['last_quote_at'],
      lastAllocationAt: r['last_allocation_at'],
      lastActivityAt: r['last_activity_at'],
      inactiveDays: Math.floor(
        (now - new Date(r['last_activity_at'] as Date).getTime()) / 86_400_000,
      ),
      quotes: Number(r['quotes']),
      trips: Number(r['trips']),
      score: score.get(String(r['id'])) ?? null,
    }));
    return { ...toPage(data, Number(total ?? 0), q), thresholdDays: days };
  }

  // ------------------------------------------------------------------ partner and leaderboard (ATOL-615, US-M23-05)

  /** The partner's own score and rank for the current month, with quote speed (ATOL-604 backend). */
  async mine(user: AuthUser) {
    if (user.type !== 'VENDOR' || !user.vendorId) throw new AppException('FORBIDDEN');
    const period = snapshotPeriod('MONTH', istDay(new Date()));
    const [row] = await this.compute('VENDOR', period.fromTs, period.toTs, [user.vendorId]);
    const snap = await this.prisma.scorecard.findUnique({
      where: {
        subjectType_subjectId_periodType_periodStart: {
          subjectType: 'VENDOR',
          subjectId: user.vendorId,
          periodType: 'MONTH',
          periodStart: new Date(`${period.start}T00:00:00Z`),
        },
      },
      select: { rank: true, updatedAt: true },
    });
    const m = (row?.metrics ?? {}) as Record<string, Record<string, unknown> | undefined>;
    return {
      period: { type: 'MONTH', start: period.start, end: period.end },
      score: row?.score ?? null,
      rank: snap?.rank ?? null,
      asOf: snap?.updatedAt ?? null,
      quotedPct: m['requirements']?.['quotedPct'] ?? null,
      medianResponseSec: m['responseTime']?.['medianSec'] ?? null,
      reliabilityPct: m['placements']?.['reliabilityPct'] ?? null,
      trips: m['placements']?.['trips'] ?? 0,
    };
  }

  /**
   * Monthly leaderboard (US-M23-05): top 10 vendors by the vendor score (response, price, reliability, client rating),
   * blacklisted ones excluded, vendors with fewer trips than the minimum shown as "not ranked". No rates anywhere.
   * Staff need `scores.league`; a partner sees the same table plus their own position.
   */
  async leaderboard(user: AuthUser, q: LeaderboardQueryDto) {
    if (user.type === 'STAFF' && !user.permissions.has('scores.league'))
      throw new AppException('FORBIDDEN');
    const today = istDay(new Date());
    const month = q.month ? `${q.month}-01` : monthStart(addDays(monthStart(today), -1));
    if (Number.isNaN(Date.parse(`${month}T00:00:00Z`)))
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'month', code: 'INVALID_FORMAT' }],
      });
    const period = snapshotPeriod('MONTH', month);
    const minTrips = await this.settings.get('scores.leaderboardMinTrips');
    const { rows, asOf, source } = await this.snapshotRows('VENDOR', period, null);
    const vendors = await this.prisma.vendor.findMany({
      where: { id: { in: rows.map((r) => r.subjectId) }, deletedAt: null },
      select: { id: true, firm: true, status: true },
    });
    const info = new Map(vendors.map((v) => [v.id, v]));
    const blocked = await this.blacklist.blockedIds(['VENDOR', 'OWNER'], [...info.keys()]);
    const eligible = rows.filter((r) => {
      const v = info.get(r.subjectId);
      return !!v && v.status !== 'BLACKLISTED' && !blocked.has(r.subjectId);
    });
    const tripsOf = (r: ComputedScore): number =>
      Number((r.metrics['placements'] as { trips?: number } | undefined)?.trips ?? 0);
    const ranked = eligible.filter((r) => r.score !== null && tripsOf(r) >= minTrips);
    const ranks = rankSubjects(
      ranked.map((r) => ({ id: r.subjectId, score: r.score, volume: r.volume })),
    );
    const ordered = [...ranked].sort(
      (a, b) => (ranks.get(a.subjectId) as number) - (ranks.get(b.subjectId) as number),
    );
    const row = (r: ComputedScore) => {
      const values = (r.metrics['values'] ?? {}) as Record<string, number | null>;
      return {
        rank: ranks.get(r.subjectId) ?? null,
        vendorId: r.subjectId,
        firm: info.get(r.subjectId)?.firm ?? null,
        score: r.score,
        trips: tripsOf(r),
        components: {
          response: values['responseSpeed'] ?? null,
          price: values['priceCompetitiveness'] ?? null,
          reliability: values['reliability'] ?? null,
        },
      };
    };
    let own: Record<string, unknown> | undefined;
    if (user.type === 'VENDOR' && user.vendorId) {
      const r = eligible.find((x) => x.subjectId === user.vendorId);
      own = !r
        ? { ranked: false, rank: null, trips: 0, minTrips }
        : ranks.has(r.subjectId)
          ? { ranked: true, ...row(r), minTrips }
          : { ranked: false, rank: null, trips: tripsOf(r), minTrips };
    }
    return {
      month: month.slice(0, 7),
      minTrips,
      asOf,
      source,
      top: ordered.slice(0, 10).map(row),
      ...(own ? { own } : {}),
      notRankedCount: eligible.length - ranked.length,
    };
  }
}
