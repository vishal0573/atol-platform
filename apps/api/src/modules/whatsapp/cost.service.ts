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
      budget: {
        budgetPaise,
        usedPercent:
          budgetPaise > 0 ? Math.round((totals.costPaise / budgetPaise) * 1000) / 10 : null,
        levelsCrossed: crossedBudgetLevels(totals.costPaise, budgetPaise),
      },
      byBranch: [...byBranch.entries()].map(([branchId, v]) => ({
        branchId,
        branchName: branchId ? (names.get(branchId) ?? null) : null,
        ...v,
      })),
      rows: data,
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
