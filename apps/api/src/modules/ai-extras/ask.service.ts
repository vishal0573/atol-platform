import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { ScopeService } from '../../common/scope';
import { aiException } from '../ai/ai-errors';
import { AiService } from '../ai/ai.service';
import { ASK_PLAN_SCHEMA, ASK_SYSTEM } from '../ai/features/analytics-ask';
import { SettingsService } from '../config/settings.service';
import {
  aggregate,
  DIMENSIONS,
  FORBIDDEN_TERMS,
  MetricName,
  METRICS,
  validatePlan,
  ValidPlan,
} from './domain/ask-plan';

const TZ = 'Asia/Kolkata';
const MAX_ROWS = 20_000;

interface Fact {
  value: number;
  at: Date;
  origin: string;
  destination: string;
  vehicle: string;
  vendor: string;
  branch: string;
  client: string;
}

const inr = (paise: number): string => `Rs ${Math.round(paise / 100).toLocaleString('en-IN')}`;

/**
 * "Ask in plain language" (ATOL-621, design 06 section 8). The model only turns the question into a plan; the plan is
 * validated against an allow-list, run through the user's data scope, and the numbers come from the rows. Forbidden
 * fields (margin, client rate, outstanding, salary, personal data) are refused before and after the model. The wording
 * of the answer is rule based, so every number in it is a number from the rows.
 */
@Injectable()
export class AskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly ai: AiService,
    private readonly settings: SettingsService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  private async refuse(user: AuthUser, question: string, reason: string): Promise<never> {
    // asking about forbidden fields is logged for audit (design 06 section 8 guardrails); the question text is kept short
    await this.audit.record({
      action: 'REJECT',
      entity: 'AiQuestion',
      actorId: user.id,
      after: { reason, question: question.slice(0, 200) },
    });
    throw new AppException('AI_QUESTION_REFUSED', { reason });
  }

  private async countToday(user: AuthUser): Promise<number> {
    const key = `ai:ask:${user.id}:${formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd')}`;
    const n = await this.redis.cache.incr(key).catch(() => 1);
    if (n === 1) await this.redis.cache.expire(key, 90_000).catch(() => null);
    return n;
  }

  async ask(dto: { question: string; language?: string }, user: AuthUser) {
    const flags = await this.settings.get('ai.extras');
    if (!flags.ask) throw new AppException('AI_DISABLED');
    const question = dto.question.trim();
    if (FORBIDDEN_TERMS.test(question)) return this.refuse(user, question, 'forbidden_field');
    const limit = await this.settings.get('ai.askDailyLimit');
    if ((await this.countToday(user)) > limit) throw new AppException('RATE_LIMITED', { limit });

    const [locations, vehicleTypes] = await Promise.all([
      this.prisma.location.findMany({
        where: { isActive: true },
        select: { name: true },
        take: 400,
        orderBy: { name: 'asc' },
      }),
      this.prisma.vehicleType.findMany({
        where: { isActive: true },
        select: { name: true },
        take: 100,
        orderBy: { name: 'asc' },
      }),
    ]);
    const rates = canSeeVendorRate(user);
    const metrics = (Object.keys(METRICS) as MetricName[]).filter((m) => rates || !METRICS[m].rate);
    const today = formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd');
    const res = await this.ai.run({
      feature: 'analytics.ask',
      system: ASK_SYSTEM,
      content: JSON.stringify({
        question,
        language: dto.language ?? user.language,
        today,
        user: { role: user.roles[0] ?? 'staff' },
        semantic_layer: {
          metrics,
          dimensions: [...new Set(Object.values(DIMENSIONS).flat())],
          aggregations: ['min', 'max', 'avg', 'median', 'p90', 'count'],
          forbidden: ['margin', 'client_rate', 'outstanding', 'profit', 'salary', 'pii'],
        },
        locations: locations.map((l) => l.name),
        vehicle_types: vehicleTypes.map((v) => v.name),
      }),
      schema: ASK_PLAN_SCHEMA,
      maxTokens: 700,
      temperature: 0,
      source: 'none',
      userId: user.id,
      entity: { type: 'AiQuestion', id: user.id },
    });
    if (!res.ok) throw aiException(res.reason);
    const d = res.data;
    const language = d.language;
    if (!d.can_answer) {
      if (d.refusal_reason === 'forbidden_field' || d.refusal_reason === 'outside_permission')
        return this.refuse(user, question, d.refusal_reason);
      if (d.refusal_reason === 'too_vague' && d.clarifying_question)
        return {
          answered: false,
          needsClarification: true,
          clarifyingQuestion: d.clarifying_question,
          language,
          requestId: res.requestId,
        };
      return {
        answered: false,
        reason: d.refusal_reason ?? 'not_in_semantic_layer',
        language,
        requestId: res.requestId,
      };
    }
    const check = validatePlan(d.plan);
    if (!check.ok)
      return {
        answered: false,
        reason: 'not_in_semantic_layer',
        detail: check.reason,
        language,
        requestId: res.requestId,
      };
    if (METRICS[check.plan.metric].rate && !rates)
      return this.refuse(user, question, 'outside_permission');
    const out = await this.execute(check.plan, user);
    await this.ai.setOutcome(res.requestId, 'ACCEPTED').catch(() => undefined);
    return { answered: true, language, requestId: res.requestId, ...out };
  }

  // ------------------------------------------------------------------ execution (deterministic)

  private nameFilter(values: string[]) {
    return { in: values, mode: 'insensitive' as const };
  }

  private async facts(plan: ValidPlan, user: AuthUser): Promise<Fact[]> {
    const f = (dim: string): string[] | undefined => {
      const x = plan.filters.find((p) => p.dimension === dim);
      if (!x) return undefined;
      return (Array.isArray(x.value) ? x.value : [x.value]).map(String);
    };
    const origin = f('origin');
    const destination = f('destination');
    const vehicle = f('vehicle_type');
    const vendor = f('vendor');
    const branch = f('branch');
    const routeFilter: Prisma.RouteWhereInput = {
      ...(origin ? { origin: { name: this.nameFilter(origin) } } : {}),
      ...(destination ? { destination: { name: this.nameFilter(destination) } } : {}),
    };
    const hasRoute = !!origin || !!destination;
    const routeSel = {
      select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
    } as const;

    if (plan.metric === 'placed_rate_inr') {
      const where: Prisma.RateHistoryWhereInput = {
        placedAt: { gte: plan.from, lte: plan.to },
        isInternal: false,
        ...(hasRoute ? { route: routeFilter } : {}),
        ...(vehicle ? { vehicleType: { name: { in: vehicle, mode: 'insensitive' } } } : {}),
        ...(vendor ? { vendor: { firm: { in: vendor, mode: 'insensitive' } } } : {}),
        ...(branch ? { branch: { name: { in: branch, mode: 'insensitive' } } } : {}),
        // data scope: branches of the caller (company sees all)
        ...(user.scope.company ? {} : { branchId: { in: user.scope.branchIds } }),
      };
      const rows = await this.prisma.rateHistory.findMany({
        where,
        take: MAX_ROWS,
        orderBy: { placedAt: 'desc' },
        select: {
          ratePaise: true,
          placedAt: true,
          route: routeSel,
          vehicleType: { select: { name: true } },
          vendor: { select: { firm: true } },
          branch: { select: { name: true } },
        },
      });
      return rows.map((r) => ({
        value: Number(r.ratePaise),
        at: r.placedAt,
        origin: r.route.origin.name,
        destination: r.route.destination.name,
        vehicle: r.vehicleType.name,
        vendor: r.vendor?.firm ?? '',
        branch: r.branch.name,
        client: '',
      }));
    }
    if (plan.metric === 'quote_rate_inr') {
      const base: Prisma.QuoteWhereInput = {
        status: { in: ['SUBMITTED', 'SELECTED', 'NOT_SELECTED'] },
        createdAt: { gte: plan.from, lte: plan.to },
        ...(vendor ? { vendor: { firm: { in: vendor, mode: 'insensitive' } } } : {}),
        ...(vehicle ? { vehicleType: { name: { in: vehicle, mode: 'insensitive' } } } : {}),
        ...(hasRoute
          ? { OR: [{ placement: { route: routeFilter } }, { enquiryLine: { route: routeFilter } }] }
          : {}),
      };
      const where = await this.scope.scoped<Prisma.QuoteWhereInput>(user, 'Quote', base);
      const rows = await this.prisma.quote.findMany({
        where,
        take: MAX_ROWS,
        orderBy: { createdAt: 'desc' },
        select: {
          ratePaise: true,
          createdAt: true,
          vendor: { select: { firm: true } },
          vehicleType: { select: { name: true } },
          placement: {
            select: {
              route: routeSel,
              vehicleType: { select: { name: true } },
              branch: { select: { name: true } },
            },
          },
          enquiryLine: { select: { route: routeSel, vehicleType: { select: { name: true } } } },
        },
      });
      return rows.map((r) => {
        const route = r.placement?.route ?? r.enquiryLine?.route;
        return {
          value: Number(r.ratePaise),
          at: r.createdAt,
          origin: route?.origin.name ?? '',
          destination: route?.destination.name ?? '',
          vehicle:
            r.vehicleType?.name ??
            r.placement?.vehicleType.name ??
            r.enquiryLine?.vehicleType.name ??
            '',
          vendor: r.vendor.firm,
          branch: r.placement?.branch.name ?? '',
          client: '',
        };
      });
    }
    if (plan.metric === 'enquiries_count') {
      const where = await this.scope.scoped<Prisma.EnquiryWhereInput>(user, 'Enquiry', {
        deletedAt: null,
        createdAt: { gte: plan.from, lte: plan.to },
        ...(branch ? { branch: { name: { in: branch, mode: 'insensitive' } } } : {}),
      });
      const rows = await this.prisma.enquiry.findMany({
        where,
        take: MAX_ROWS,
        select: {
          createdAt: true,
          branch: { select: { name: true } },
          client: { select: { name: true } },
        },
      });
      return rows.map((r) => ({
        value: 1,
        at: r.createdAt,
        origin: '',
        destination: '',
        vehicle: '',
        vendor: '',
        branch: r.branch.name,
        client: r.client.name,
      }));
    }
    const where = await this.scope.scoped<Prisma.PlacementWhereInput>(user, 'Placement', {
      deletedAt: null,
      createdAt: { gte: plan.from, lte: plan.to },
      ...(hasRoute ? { route: routeFilter } : {}),
      ...(vehicle ? { vehicleType: { name: { in: vehicle, mode: 'insensitive' } } } : {}),
      ...(branch ? { branch: { name: { in: branch, mode: 'insensitive' } } } : {}),
    });
    const rows = await this.prisma.placement.findMany({
      where,
      take: MAX_ROWS,
      select: {
        createdAt: true,
        route: routeSel,
        vehicleType: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      value: 1,
      at: r.createdAt,
      origin: r.route.origin.name,
      destination: r.route.destination.name,
      vehicle: r.vehicleType.name,
      vendor: '',
      branch: r.branch.name,
      client: '',
    }));
  }

  private groupKey(f: Fact, dims: string[]): string {
    return dims
      .map((d) =>
        d === 'route'
          ? `${f.origin} - ${f.destination}`
          : d === 'origin'
            ? f.origin
            : d === 'destination'
              ? f.destination
              : d === 'vehicle_type'
                ? f.vehicle
                : d === 'vendor'
                  ? f.vendor
                  : d === 'branch'
                    ? f.branch
                    : d === 'client'
                      ? f.client
                      : formatInTimeZone(f.at, TZ, 'yyyy-MM'),
      )
      .join(' | ');
  }

  private async execute(plan: ValidPlan, user: AuthUser) {
    const facts = await this.facts(plan, user);
    const isRate = METRICS[plan.metric].rate;
    const how = isRate ? plan.aggregation : 'count';
    const groups = new Map<string, number[]>();
    for (const f of facts) {
      const k = plan.groupBy.length ? this.groupKey(f, plan.groupBy) : 'all';
      groups.set(k, [...(groups.get(k) ?? []), f.value]);
    }
    let rows = [...groups].map(([group, vals]) => ({
      group: group === 'all' ? null : group,
      value: aggregate(vals, how),
      count: vals.length,
    }));
    rows = rows
      .filter((r) => r.value !== null)
      .sort(
        (a, b) => (plan.orderDir === 'asc' ? 1 : -1) * ((a.value as number) - (b.value as number)),
      )
      .slice(0, plan.limit);
    const detail =
      plan.showRows && isRate
        ? [...facts]
            .sort((a, b) => (plan.orderDir === 'asc' ? 1 : -1) * (a.value - b.value))
            .slice(0, 10)
            .map((f) => ({
              date: formatInTimeZone(f.at, TZ, 'yyyy-MM-dd'),
              route: `${f.origin} - ${f.destination}`,
              vehicleType: f.vehicle,
              vendor: f.vendor,
              ratePaise: f.value,
            }))
        : [];
    return {
      metric: plan.metric,
      aggregation: how,
      period: {
        from: formatInTimeZone(plan.from, TZ, 'yyyy-MM-dd'),
        to: formatInTimeZone(plan.to, TZ, 'yyyy-MM-dd'),
        label: plan.periodLabel,
      },
      basedOn: facts.length,
      truncated: facts.length >= MAX_ROWS,
      rows,
      detail,
      answer: this.words(plan, rows, facts.length),
    };
  }

  /** Rule-based wording: every number printed is a number from the rows (design 06 section 8, numeric fidelity). */
  private words(
    plan: ValidPlan,
    rows: { group: string | null; value: number | null; count: number }[],
    n: number,
  ): string {
    if (!n || !rows.length) return `No data for ${plan.periodLabel}.`;
    const top = rows[0] as { group: string | null; value: number | null };
    const isRate = METRICS[plan.metric].rate;
    const v = isRate && plan.aggregation !== 'count' ? inr(top.value as number) : String(top.value);
    const label = plan.metric.replace(/_inr$/, '').replace(/_/g, ' ');
    const who = top.group ? ` for ${top.group}` : '';
    return `${plan.aggregation === 'count' || !isRate ? 'Count' : `${plan.aggregation} of ${label}`}${who} in ${plan.periodLabel}: ${v}, based on ${n} record${n === 1 ? '' : 's'}. Details below.`;
  }
}
