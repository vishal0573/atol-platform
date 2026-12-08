import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CostCategory,
  crossedBudgetLevels,
  DEFAULT_RATE_CARD_PAISE,
  costPaiseFor,
  totalsOf,
} from './domain/cost';

/** `2026-12` -> [start, end) in IST (the company reports in Asia/Kolkata). */
export function monthRange(
  month?: string,
  now: Date = new Date(),
): { from: Date; to: Date; label: string } {
  const IST = 5.5 * 3_600_000;
  let y: number;
  let m: number;
  const parsed = month && /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (parsed) {
    y = Number(parsed[1]);
    m = Number(parsed[2]) - 1;
  } else {
    const ist = new Date(now.getTime() + IST);
    y = ist.getUTCFullYear();
    m = ist.getUTCMonth();
  }
  const from = new Date(Date.UTC(y, m, 1) - IST);
  const to = new Date(Date.UTC(y, m + 1, 1) - IST);
  return { from, to, label: `${y}-${String(m + 1).padStart(2, '0')}` };
}

/** Branch x channel totals of the month (ATOL-527): who spends on which channel. */
export function byBranchChannelOf(
  rows: readonly {
    branchId: string | null;
    channel: string;
    messages: number;
    billable: number;
    costPaise: number;
  }[],
) {
  const m = new Map<
    string,
    {
      branchId: string | null;
      channel: string;
      messages: number;
      billable: number;
      costPaise: number;
    }
  >();
  for (const r of rows) {
    const k = `${r.branchId ?? '-'}|${r.channel}`;
    const t = m.get(k) ?? {
      branchId: r.branchId,
      channel: r.channel,
      messages: 0,
      billable: 0,
      costPaise: 0,
    };
    t.messages += r.messages;
    t.billable += r.billable;
    t.costPaise += r.costPaise;
    m.set(k, t);
  }
  return [...m.values()].sort((a, b) => b.costPaise - a.costPaise || b.messages - a.messages);
}

interface CostSqlRow {
  branch_id: string | null;
  channel: string;
  category: string | null;
  template_code: string | null;
  messages: bigint;
  billable: bigint;
  cost_paise: bigint | null;
}

/** Message cost per branch / category / template / month (M08 US-M08-08) and the budget alert (ATOL-425). */
@Injectable()
export class CostService {
  private readonly logger = new Logger(CostService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly redis: RedisService,
    private readonly notifications: NotificationsService,
  ) {}

  async rateCard() {
    return this.settings.get('wa.rateCardPaise').catch(() => DEFAULT_RATE_CARD_PAISE);
  }

  /** Price of one message of a category as recorded on the message row. */
  async costFor(category: CostCategory | null, billable: boolean): Promise<number> {
    return costPaiseFor(category, billable, await this.rateCard());
  }

  /** Cost report. Staff below company scope see only their branches; unattributed messages show under branch null. */
  async summary(user: AuthUser, q: { month?: string; branchId?: string }) {
    const { from, to, label } = monthRange(q.month);
    const branchIds = user.scope.company ? null : user.scope.branchIds;
    if (q.branchId && branchIds && !branchIds.includes(q.branchId))
      throw new AppException('FORBIDDEN');
    const branchFilter = q.branchId
      ? Prisma.sql`AND m.branch_id = ${q.branchId}::uuid`
      : branchIds
        ? Prisma.sql`AND m.branch_id = ANY(${branchIds}::uuid[])`
        : Prisma.empty;
    const rows = await this.prisma.$queryRaw<CostSqlRow[]>`
      SELECT m.branch_id, m.channel::text AS channel, m.cost_category AS category, t.code AS template_code,
             COUNT(*)::bigint AS messages,
             COUNT(*) FILTER (WHERE m.billable)::bigint AS billable,
             COALESCE(SUM(m.cost_paise), 0)::bigint AS cost_paise
      FROM messages m
      LEFT JOIN message_templates t ON t.id = m.template_id
      WHERE m.created_at >= ${from} AND m.created_at < ${to}
        AND m.status NOT IN ('SUPPRESSED')
        ${branchFilter}
      GROUP BY m.branch_id, m.channel, m.cost_category, t.code
      ORDER BY cost_paise DESC, messages DESC`;
    const data = rows.map((r) => ({
      branchId: r.branch_id,
      channel: r.channel,
      category: r.category,
      templateCode: r.template_code,
      messages: Number(r.messages),
      billable: Number(r.billable),
      costPaise: Number(r.cost_paise ?? 0),
    }));
    const gstPercent = await this.settings.get('wa.gstPercent');
    const budgetPaise = await this.settings.get('wa.monthlyBudgetPaise');
    const wholeCompany = !branchIds && !q.branchId;
    const totals = totalsOf(data, gstPercent);
    const byBranch = new Map<string | null, { messages: number; costPaise: number }>();
    for (const r of data) {
      const b = byBranch.get(r.branchId) ?? { messages: 0, costPaise: 0 };
      b.messages += r.messages;
      b.costPaise += r.costPaise;
      byBranch.set(r.branchId, b);
    }
    const names = new Map(
      (
        await this.prisma.branch.findMany({
          where: { id: { in: [...byBranch.keys()].filter((b): b is string => !!b) } },
          select: { id: true, name: true },
        })
      ).map((b) => [b.id, b.name]),
    );
    return {
      month: label,
      gstPercent,
      totals,
      // D-99: the budget is one figure for the whole company, so it is compared only with the whole company's cost
      budget: {
        budgetPaise,
        wholeCompany,
        usedPercent:
          wholeCompany && budgetPaise > 0
            ? Math.round((totals.costPaise / budgetPaise) * 1000) / 10
            : null,
        levelsCrossed: wholeCompany ? crossedBudgetLevels(totals.costPaise, budgetPaise) : [],
      },
      byBranchChannel: byBranchChannelOf(data),
      byBranch: [...byBranch.entries()].map(([branchId, v]) => ({
        branchId,
        branchName: branchId ? (names.get(branchId) ?? null) : null,
        ...v,
      })),
      rows: data,
    };
  }

  /**
   * Cost per branch, channel and month for a range of months (ATOL-527, M13 US-M13-13). Same scope rule and same GST
   * handling as `summary`; at most 24 months. `from` / `to` are `YYYY-MM` (default: the current month).
   */
  async monthlyReport(user: AuthUser, q: { from?: string; to?: string; branchId?: string }) {
    const a = monthRange(q.from);
    const b = monthRange(q.to ?? q.from);
    if (b.from < a.from || (b.to.getTime() - a.from.getTime()) / 86_400_000 > 24 * 31)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'to', code: b.from < a.from ? 'INVALID_DATE_RANGE' : 'RANGE_TOO_LONG' }],
      });
    const branchIds = user.scope.company ? null : user.scope.branchIds;
    if (q.branchId && branchIds && !branchIds.includes(q.branchId))
      throw new AppException('FORBIDDEN');
    const branchFilter = q.branchId
      ? Prisma.sql`AND m.branch_id = ${q.branchId}::uuid`
      : branchIds
        ? Prisma.sql`AND m.branch_id = ANY(${branchIds}::uuid[])`
        : Prisma.empty;
    const rows = await this.prisma.$queryRaw<
      (Omit<CostSqlRow, 'template_code'> & { month: string; delivered: bigint })[]
    >`
      SELECT to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, m.branch_id, m.channel::text AS channel,
             m.cost_category AS category,
             COUNT(*)::bigint AS messages, COUNT(*) FILTER (WHERE m.billable)::bigint AS billable,
             COUNT(*) FILTER (WHERE m.status::text IN ('DELIVERED', 'READ'))::bigint AS delivered,
             COALESCE(SUM(m.cost_paise), 0)::bigint AS cost_paise
      FROM messages m
      WHERE m.created_at >= ${a.from} AND m.created_at < ${b.to} AND m.status NOT IN ('SUPPRESSED')
        ${branchFilter}
      GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3, 4`;
    const data = rows.map((r) => ({
      month: r.month,
      branchId: r.branch_id,
      channel: r.channel,
      category: r.category,
      delivered: Number(r.delivered),
      messages: Number(r.messages),
      billable: Number(r.billable),
      costPaise: Number(r.cost_paise ?? 0),
    }));
    const gstPercent = await this.settings.get('wa.gstPercent');
    const names = new Map(
      (
        await this.prisma.branch.findMany({
          where: {
            id: { in: [...new Set(data.map((r) => r.branchId).filter((x): x is string => !!x))] },
          },
          select: { id: true, name: true },
        })
      ).map((x) => [x.id, x.name]),
    );
    const months = [...new Set(data.map((r) => r.month))].sort();
    const budgetPaise = await this.settings.get('wa.monthlyBudgetPaise');
    const byMonth = months.map((month) => {
      const rowsOf = data.filter((r) => r.month === month);
      return {
        month,
        ...totalsOf(rowsOf, gstPercent),
        delivered: rowsOf.reduce((x, r) => x + r.delivered, 0),
      };
    });
    return {
      from: a.label,
      to: b.label,
      gstPercent,
      totals: {
        ...totalsOf(data, gstPercent),
        delivered: data.reduce((x, r) => x + r.delivered, 0),
      },
      byMonth,
      // US-M13-13 criterion 2: months whose cost is over the monthly budget (visible cost; 0 budget = none set)
      // (D-99: only when the view is the whole company; a branch's cost is not compared with the company budget)
      budget: {
        budgetPaise,
        wholeCompany: !branchIds && !q.branchId,
        overBudget:
          !branchIds && !q.branchId && budgetPaise > 0
            ? byMonth
                .filter((m) => m.costPaise > budgetPaise)
                .map((m) => ({
                  month: m.month,
                  costPaise: m.costPaise,
                  overPaise: m.costPaise - budgetPaise,
                }))
            : [],
      },
      rows: data.map((r) => ({
        ...r,
        branchName: r.branchId ? (names.get(r.branchId) ?? null) : null,
      })),
    };
  }

  /**
   * Company-wide month-to-date spend vs `wa.monthlyBudgetPaise`; alerts the administrators and the MD once per level
   * per month (80 and 100 percent, no automatic stop). Cheap: rate limited to one check per 30 s.
   */
  async checkBudget(now: Date = new Date()): Promise<{ spentPaise: number; alerted: number[] }> {
    const budget = await this.settings.get('wa.monthlyBudgetPaise');
    if (budget <= 0) return { spentPaise: 0, alerted: [] };
    const gate = await this.redis.cache
      .set('wa:budget:gate', '1', 'EX', 30, 'NX')
      .catch(() => 'OK');
    if (gate !== 'OK') return { spentPaise: 0, alerted: [] };
    const { from, to, label } = monthRange(undefined, now);
    const agg = await this.prisma.message.aggregate({
      where: { createdAt: { gte: from, lt: to }, billable: true },
      _sum: { costPaise: true },
    });
    const spent = Number(agg._sum.costPaise ?? 0);
    const alerted: number[] = [];
    for (const level of crossedBudgetLevels(spent, budget)) {
      const first = await this.redis.cache
        .set(`wa:budget:alert:${label}:${level}`, '1', 'EX', 40 * 86_400, 'NX')
        .catch(() => 'OK');
      if (first !== 'OK') continue;
      alerted.push(level);
      await this.notifications.notify(
        { roles: ['ADMIN', 'MD', 'CFO'] },
        {
          type: 'wa.budget',
          titleKey: `notif.wa.budget_${level}.title`,
          bodyKey: `notif.wa.budget_${level}.body`,
          params: { percent: level, spentPaise: spent, budgetPaise: budget, month: label },
          severity: level === 100 ? 'CRITICAL' : 'WARN',
          deepLink: '/settings/whatsapp/cost',
        },
      );
      this.logger.warn(`WhatsApp budget ${level}% reached for ${label} (${spent}/${budget} paise)`);
    }
    return { spentPaise: spent, alerted };
  }
}
