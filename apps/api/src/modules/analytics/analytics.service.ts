import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { AggFilter, AggregatesService, GroupBy } from './aggregates.service';
import {
  EnquiryCounts,
  EnquiryRates,
  PlacementCounts,
  SuccessUnit,
  TargetMarker,
  enquiryRates,
  enquiryStages,
  placementSuccess,
  shares,
  targetMarker,
} from './domain/kpi';
import { Period, addDays, monthStart, nextMonthStart, resolvePeriod } from './domain/period';
import type { ScopedPeriodQueryDto } from './dto/period.dto';
import type {
  EnquiryFunnelQueryDto,
  LostBusinessQueryDto,
  PlacementFunnelQueryDto,
  SetTargetsDto,
  VehicleShareQueryDto,
} from './dto/analytics.dto';
import { RefreshService } from './refresh.service';

const TARGET_KEYS = {
  enquiryConversionPct: 'analytics.target.enquiryConversionPct',
  placementSuccessPct: 'analytics.target.placementSuccessPct',
  rateSentInTimePct: 'analytics.target.rateSentInTimePct',
} as const;

export interface Targets {
  enquiryConversionPct: number | null;
  placementSuccessPct: number | null;
  rateSentInTimePct: number | null;
}

/** Funnels, vehicle share, lost-business analytics and the targets (M20, ATOL-515 / 520), all from the aggregates. */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aggs: AggregatesService,
    private readonly settings: SettingsService,
    private readonly refresh: RefreshService,
  ) {}

  /** Validated period; problems become 422 field errors. */
  period(
    q: { period?: ScopedPeriodQueryDto['period']; from?: string; to?: string },
    now?: Date,
  ): Period {
    const { period, problems } = resolvePeriod(q, now);
    if (problems.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: problems.map((p) => ({ field: p.field, code: p.code })),
      });
    return period;
  }

  /** Branch ids implied by branch / region / zone filters (`undefined` = no restriction beyond the data scope). */
  async branchFilter(q: {
    branchId?: string;
    regionId?: string;
    zoneId?: string;
  }): Promise<string[] | undefined> {
    if (!q.branchId && !q.regionId && !q.zoneId) return undefined;
    const rows = await this.prisma.branch.findMany({
      where: {
        ...(q.branchId ? { id: q.branchId } : {}),
        ...(q.regionId ? { regionId: q.regionId } : {}),
        ...(q.zoneId ? { zoneId: q.zoneId } : {}),
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async aggFilter(
    q: ScopedPeriodQueryDto & { excludeTypes?: string; groupBy?: GroupBy },
    now?: Date,
  ): Promise<{ period: Period; filter: AggFilter }> {
    const period = this.period(q, now);
    const types = q.excludeTypes
      ? ['SINGLE', 'MULTIPLE', 'RFQ', 'CONTRACT'].filter(
          (t) =>
            !q
              .excludeTypes!.split(',')
              .map((x) => x.trim())
              .includes(t),
        )
      : undefined;
    return {
      period,
      filter: {
        from: period.from,
        to: period.to,
        branchIds: await this.branchFilter(q),
        ownerIds: q.ownerId ? [q.ownerId] : undefined,
        types,
        groupBy: q.groupBy,
      },
    };
  }

  // ------------------------------------------------------------------ targets (US-M20-13)

  /** Company targets, or the branch's own where one is set (a branch value overrides the company value). */
  async targetsFor(branchId?: string): Promise<Targets> {
    const ctx = branchId ? { branchId } : {};
    const [a, b, c] = await Promise.all([
      this.settings.get(TARGET_KEYS.enquiryConversionPct, ctx),
      this.settings.get(TARGET_KEYS.placementSuccessPct, ctx),
      this.settings.get(TARGET_KEYS.rateSentInTimePct, ctx),
    ]);
    return { enquiryConversionPct: a, placementSuccessPct: b, rateSentInTimePct: c };
  }

  /** The one branch a scoped report is about: the branch filter, else the caller's only branch. */
  singleBranch(user: AuthUser, branchId?: string): string | undefined {
    if (branchId) return branchId;
    if (!user.scope.company && user.scope.branchIds.length === 1) return user.scope.branchIds[0];
    return undefined;
  }

  async setTargets(actor: AuthUser, dto: SetTargetsDto) {
    const target = dto.branchId
      ? ({ scope: 'BRANCH', scopeId: dto.branchId } as const)
      : ({ scope: 'GLOBAL' } as const);
    for (const [field, key] of Object.entries(TARGET_KEYS)) {
      const v = (dto as unknown as Record<string, number | null | undefined>)[field];
      if (v === undefined) continue;
      await this.settings.set(actor, key, v, target);
    }
    return { branchId: dto.branchId ?? null, targets: await this.targetsFor(dto.branchId) };
  }

  // ------------------------------------------------------------------ labels and drill

  async labels(groupBy: GroupBy, keys: (string | null)[]): Promise<Map<string, string>> {
    const ids = keys.filter((k): k is string => !!k);
    const out = new Map<string, string>();
    if (!ids.length) return out;
    if (groupBy === 'branch')
      (
        await this.prisma.branch.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      ).forEach((r) => out.set(r.id, r.name));
    else if (groupBy === 'region')
      (
        await this.prisma.region.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      ).forEach((r) => out.set(r.id, r.name));
    else if (groupBy === 'zone')
      (
        await this.prisma.zone.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      ).forEach((r) => out.set(r.id, r.name));
    else if (groupBy === 'employee')
      (
        await this.prisma.employee.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      ).forEach((r) => out.set(r.id, r.name));
    return out;
  }

  /** Register filters that reproduce one group of a report (the list behind a figure, US-M13-09). */
  drillBase(
    q: ScopedPeriodQueryDto & { excludeTypes?: string },
    period: Period,
    groupBy: GroupBy | undefined,
    key: string | null,
  ): Record<string, string> {
    const p: Record<string, string> = { from: period.from, to: period.to };
    if (q.branchId) p['branchId'] = q.branchId;
    if (q.regionId) p['regionId'] = q.regionId;
    if (q.zoneId) p['zoneId'] = q.zoneId;
    if (q.ownerId) p['ownerId'] = q.ownerId;
    if (q.excludeTypes) p['excludeTypes'] = q.excludeTypes;
    if (key) {
      if (groupBy === 'branch') p['branchId'] = key;
      else if (groupBy === 'region') p['regionId'] = key;
      else if (groupBy === 'zone') p['zoneId'] = key;
      else if (groupBy === 'employee') p['ownerId'] = key;
      else if (groupBy === 'type') p['type'] = key;
      else if (groupBy === 'day') {
        p['from'] = key;
        p['to'] = key;
      } else if (groupBy === 'month') {
        p['from'] = `${key}-01`;
        p['to'] = addDays(nextMonthStart(`${key}-01`), -1);
        if (p['from'] < period.from) p['from'] = period.from;
        if (p['to'] > period.to) p['to'] = period.to;
      }
    }
    return p;
  }

  // ------------------------------------------------------------------ funnels

  private enquiryRow(counts: EnquiryCounts, targets: Targets, drill: Record<string, string>) {
    const rates: EnquiryRates = enquiryRates(counts);
    return {
      counts,
      stages: enquiryStages(counts).map((s) => ({
        ...s,
        drill: { register: 'enquiries', params: { ...drill, stage: s.key } },
      })),
      rates,
      targets: {
        conversion: targetMarker(rates.conversionPct, targets.enquiryConversionPct),
        rateSentInTime: targetMarker(rates.rateSentInTimePct, targets.rateSentInTimePct),
      } as Record<string, TargetMarker>,
    };
  }

  async enquiryFunnel(user: AuthUser, q: EnquiryFunnelQueryDto) {
    const { period, filter } = await this.aggFilter(q);
    const groupBy = q.groupBy ?? 'none';
    const [rows, total] = await Promise.all([
      groupBy === 'none' ? Promise.resolve([]) : this.aggs.enquiryCounts(user, filter),
      this.aggs.enquiryTotal(user, filter),
    ]);
    const labels = await this.labels(
      groupBy,
      rows.map((r) => r.key),
    );
    const company = await this.targetsFor(this.singleBranch(user, q.branchId));
    const data = [];
    for (const r of rows) {
      const t = groupBy === 'branch' && r.key ? await this.targetsFor(r.key) : company;
      data.push({
        key: r.key,
        label: (r.key && labels.get(r.key)) || r.key,
        ...this.enquiryRow(r.counts, t, this.drillBase(q, period, groupBy, r.key)),
      });
    }
    return {
      period: { preset: period.preset, from: period.from, to: period.to },
      groupBy,
      unit: 'enquiries',
      note: 'An enquiry counts in the IST day it was created; drafts and scheduled enquiries are not counted',
      targets: company,
      total: this.enquiryRow(total, company, this.drillBase(q, period, undefined, null)),
      data,
      freshness: await this.refresh.freshness(),
    };
  }

  private placementRow(
    counts: PlacementCounts,
    unit: SuccessUnit,
    target: number | null,
    drill: Record<string, string>,
  ) {
    const both = {
      placements: placementSuccess(counts, 'placements'),
      vehicles: placementSuccess(counts, 'vehicles'),
    };
    const main = both[unit];
    const stage = (key: string, count: number, register = 'placements') => ({
      key,
      count,
      drill: { register, params: { ...drill, stage: key } },
    });
    return {
      counts,
      stages: [
        stage('requested', counts.requested),
        stage('placed', counts.placed),
        stage('partial', counts.partial),
        stage('failed', counts.failed, 'failed-placements'),
        stage('open', counts.open),
        stage('cancelled', counts.cancelled),
      ],
      success: { ...main, other: unit === 'placements' ? both.vehicles : both.placements },
      target: targetMarker(main.ratePct, target),
    };
  }

  async placementFunnel(user: AuthUser, q: PlacementFunnelQueryDto) {
    const { period, filter } = await this.aggFilter(q);
    const groupBy = q.groupBy ?? 'none';
    const unit = q.unit ?? 'placements';
    const [rows, total] = await Promise.all([
      groupBy === 'none' ? Promise.resolve([]) : this.aggs.placementCounts(user, filter),
      this.aggs.placementTotal(user, filter),
    ]);
    const labels = await this.labels(
      groupBy,
      rows.map((r) => r.key),
    );
    const company = await this.targetsFor(this.singleBranch(user, q.branchId));
    const data = [];
    for (const r of rows) {
      const t = groupBy === 'branch' && r.key ? await this.targetsFor(r.key) : company;
      data.push({
        key: r.key,
        label: (r.key && labels.get(r.key)) || r.key,
        ...this.placementRow(
          r.counts,
          unit,
          t.placementSuccessPct,
          this.drillBase(q, period, groupBy, r.key),
        ),
      });
    }
    return {
      period: { preset: period.preset, from: period.from, to: period.to },
      groupBy,
      unit,
      note: 'Success rate = placed / (placed + partly placed + failed); cancelled by the client and still open placements are shown separately',
      targets: { placementSuccessPct: company.placementSuccessPct },
      total: this.placementRow(
        total,
        unit,
        company.placementSuccessPct,
        this.drillBase(q, period, undefined, null),
      ),
      data,
      freshness: await this.refresh.freshness(),
    };
  }

  // ------------------------------------------------------------------ vehicle share, lost business

  async vehicleShare(user: AuthUser, q: VehicleShareQueryDto) {
    const { period, filter } = await this.aggFilter(q);
    const groupBy = q.groupBy ?? 'none';
    const rows = await this.aggs.vehicleSource(user, { ...filter, groupBy });
    const byKey = new Map<string | null, Record<string, number>>();
    for (const r of rows) {
      const m = byKey.get(r.key) ?? {};
      m[r.source] = (m[r.source] ?? 0) + r.lines;
      byKey.set(r.key, m);
    }
    const labels = await this.labels(groupBy === 'branch' ? 'branch' : 'none', [...byKey.keys()]);
    const toRow = (key: string | null, m: Record<string, number>) => ({
      key,
      label: (key && labels.get(key)) || key,
      total: Object.values(m).reduce((a, b) => a + b, 0),
      sources: shares(m).map((s) => ({
        ...s,
        drill: {
          register: 'placements',
          params: {
            from: period.from,
            to: period.to,
            ...(groupBy === 'branch' && key ? { branchId: key } : {}),
            source: s.key,
          },
        },
      })),
    });
    const all: Record<string, number> = {};
    for (const m of byKey.values())
      for (const [k, v] of Object.entries(m)) all[k] = (all[k] ?? 0) + v;
    return {
      period: { preset: period.preset, from: period.from, to: period.to },
      groupBy,
      unit: 'allocation lines',
      note: 'Confirmed and completed lines, counted by month of confirmation; a line without a recorded source shows as UNKNOWN',
      total: toRow(null, all),
      data: groupBy === 'none' ? [] : [...byKey.entries()].map(([k, m]) => toRow(k, m)),
    };
  }

  async lostBusiness(user: AuthUser, q: LostBusinessQueryDto) {
    const { period, filter } = await this.aggFilter(q);
    const by = q.by ?? 'reason';
    const kind = q.kind ?? 'ENQUIRY_LOST';
    const rows = await this.aggs.losses(user, { ...filter, kind, by });
    const nil = '00000000-0000-0000-0000-000000000000';
    let labels = new Map<string, { label: string; code?: string }>();
    if (by === 'reason') {
      const found = await this.prisma.reasonCode.findMany({
        where: { id: { in: rows.map((r) => r.key).filter((k) => k !== nil) } },
        select: { id: true, code: true, label: true },
      });
      labels = new Map(found.map((r) => [r.id, { label: r.label, code: r.code }]));
    } else if (by === 'client') {
      const found = await this.prisma.client.findMany({
        where: { id: { in: rows.map((r) => r.key) } },
        select: { id: true, name: true },
      });
      labels = new Map(found.map((r) => [r.id, { label: r.name }]));
    }
    const total = rows.reduce((a, r) => a + r.count, 0);
    const register = kind === 'ENQUIRY_LOST' ? 'lost-business' : 'failed-placements';
    return {
      period: { preset: period.preset, from: monthStart(period.from), to: period.to },
      by,
      kind,
      note: 'Counted by the month the record was created (whole months)',
      total,
      data: rows.map((r) => {
        const l = labels.get(r.key);
        const params: Record<string, string> = { from: period.from, to: period.to };
        if (by === 'reason' && r.key !== nil) {
          // the "rate not updated" bucket also holds enquiries not closed yet (no reason recorded): filter by code
          if (l?.code === 'RATE_NOT_UPDATED') params['reasonCode'] = 'RATE_NOT_UPDATED';
          else params['reasonId'] = r.key;
        }
        if (by === 'client') params['clientId'] = r.key;
        if (by === 'month') {
          params['from'] = `${r.key}-01`;
          params['to'] = addDays(nextMonthStart(`${r.key}-01`), -1);
        }
        return {
          key: r.key === nil ? null : r.key,
          label: by === 'month' ? r.key : (l?.label ?? null),
          code: l?.code ?? null,
          count: r.count,
          pct: total ? Math.round((r.count / total) * 1000) / 10 : null,
          drill: { register, params },
        };
      }),
    };
  }
}
