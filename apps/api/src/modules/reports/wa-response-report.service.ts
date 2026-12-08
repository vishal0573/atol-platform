import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { fragmentToSql } from '../analytics/scope-sql';
import { EXPORT_MAX_ROWS } from '../registers/registers.service';
import { resolvePeriod, type Period } from '../analytics/domain/period';
import { maskPhone } from '../whatsapp/message-log.service';
import {
  metricCondition,
  outcomeOf,
  roundMinutes,
  toResponseRow,
  type AggSqlRow,
  type ResponseOutcome,
  type ResponseRow,
} from './domain/wa-response';
import type { WaResponseListQueryDto, WaResponseQueryDto } from './dto/wa-response.dto';

/** Columns of the conversation table under the SQL names, so the data scope is the same one the inbox applies. */
const CONV_SCOPE_RULE = { branch: 'branch_id', owner: 'assigned_to_id' } as const;

export interface WaResponseReport {
  period: { from: string; to: string };
  totals: ResponseRow;
  byPerson: (ResponseRow & { personId: string | null; name: string | null })[];
  byBranch: (ResponseRow & { branchId: string | null; name: string | null })[];
}

export interface WaResponseListRow {
  id: string;
  vendorFirm: string | null;
  contactName: string | null;
  contactPhoneMasked: string;
  status: string;
  branch: { id: string; name: string } | null;
  assignedTo: { id: string; name: string } | null;
  startedAt: Date;
  firstResponseDueAt: Date;
  firstRespondedAt: Date | null;
  replyMin: number | null;
  outcome: ResponseOutcome;
}

interface ListSqlRow {
  id: string;
  status: string;
  started_at: Date;
  first_response_due_at: Date;
  first_responded_at: Date | null;
  reply_min: number | null;
  contact_phone: string;
  vendor_firm: string | null;
  contact_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  person_id: string | null;
  person_name: string | null;
}

/**
 * WhatsApp inbox response report (US-M17-10). Everything is aggregated in SQL over the conversation and message tables,
 * inside the caller's data scope (an RM sees the branches of their region, a branch user their branch). Values are bound
 * parameters; the only SQL text is static.
 */
@Injectable()
export class WaResponseReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  private period(q: { period?: never; from?: string; to?: string }): Period {
    const { period, problems } = resolvePeriod(q);
    if (problems.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: problems.map((p) => ({ field: p.field, code: p.code })),
      });
    return period;
  }

  private async inScope(user: AuthUser, branchId?: string): Promise<Prisma.Sql> {
    const frag = await this.scope.fragment(user, CONV_SCOPE_RULE);
    const parts = [fragmentToSql(frag, 'c')];
    if (branchId) parts.push(Prisma.sql`c.branch_id = ${branchId}::uuid`);
    return Prisma.join(parts, ' AND ');
  }

  /**
   * One row per conversation whose reply clock started in the period. The clock starts at the first inbound message that
   * staff must answer after the last outbound message before the first reply of the current round (reactions and flow
   * answers are not messages to answer). Conversations created by such messages alone have no reply clock and are left out.
   */
  private cohort(p: Period, scopeSql: Prisma.Sql): Prisma.Sql {
    return Prisma.sql`
      conv AS (
        SELECT c.id, c.branch_id, c.assigned_to_id, c.status::text AS status, c.first_responded_at,
               c.first_response_due_at, c.vendor_id, c.vendor_contact_id, c.contact_phone, s.started_at,
               CASE WHEN c.first_responded_at IS NOT NULL
                    THEN GREATEST(0, EXTRACT(EPOCH FROM (c.first_responded_at - s.started_at)) / 60) END AS reply_min
        FROM wa_conversations c
        CROSS JOIN LATERAL (
          SELECT min(m.timestamp) AS started_at
          FROM wa_messages m
          WHERE m.conversation_id = c.id
            AND m.direction::text = 'IN'
            AND m.type::text NOT IN ('REACTION', 'FLOW_RESPONSE')
            AND m.timestamp > COALESCE((
              SELECT max(o.timestamp) FROM wa_messages o
              WHERE o.conversation_id = c.id AND o.direction::text = 'OUT'
                AND o.timestamp < COALESCE(c.first_responded_at, 'infinity'::timestamptz)
            ), '-infinity'::timestamptz)
        ) s
        WHERE c.first_response_due_at IS NOT NULL
          AND c.last_inbound_at >= ${p.fromTs} AND c.created_at < ${p.toTs}
          AND ${scopeSql}
      ),
      cohort AS (
        SELECT * FROM conv WHERE started_at >= ${p.fromTs} AND started_at < ${p.toTs}
      )`;
  }

  async report(q: WaResponseQueryDto, user: AuthUser, now = new Date()): Promise<WaResponseReport> {
    const p = this.period(q as never);
    const scopeSql = await this.inScope(user, q.branchId);
    const rows = await this.prisma.$queryRaw<AggSqlRow[]>(Prisma.sql`
      WITH ${this.cohort(p, scopeSql)}
      SELECT GROUPING(assigned_to_id)::int AS g_person, GROUPING(branch_id)::int AS g_branch,
             assigned_to_id AS person_id, branch_id,
             count(*)::int AS conversations,
             (count(*) FILTER (WHERE first_responded_at IS NOT NULL))::int AS replied,
             (count(*) FILTER (WHERE first_responded_at IS NOT NULL AND first_responded_at <= first_response_due_at))::int AS within_timer,
             (count(*) FILTER (WHERE first_responded_at IS NULL AND status IN ('NEW', 'ASSIGNED')))::int AS unanswered,
             (count(*) FILTER (WHERE first_responded_at IS NULL AND status IN ('NEW', 'ASSIGNED') AND first_response_due_at < ${now}))::int AS overdue_unanswered,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY reply_min) FILTER (WHERE reply_min IS NOT NULL) AS median_min
      FROM cohort
      GROUP BY GROUPING SETS ((), (assigned_to_id), (branch_id))`);

    const personIds = rows.filter((r) => r.g_person === 0 && r.person_id).map((r) => r.person_id!);
    const branchIds = rows.filter((r) => r.g_branch === 0 && r.branch_id).map((r) => r.branch_id!);
    const [people, branches] = await Promise.all([
      this.prisma.employee.findMany({
        where: { id: { in: personIds } },
        select: { id: true, name: true },
      }),
      this.prisma.branch.findMany({
        where: { id: { in: branchIds } },
        select: { id: true, name: true },
      }),
    ]);
    const pn = new Map(people.map((x) => [x.id, x.name]));
    const bn = new Map(branches.map((x) => [x.id, x.name]));
    const empty: AggSqlRow = {
      g_person: 1,
      g_branch: 1,
      person_id: null,
      branch_id: null,
      conversations: 0,
      replied: 0,
      within_timer: 0,
      unanswered: 0,
      overdue_unanswered: 0,
      median_min: null,
    };
    const byLoad = (a: ResponseRow, b: ResponseRow) =>
      b.unanswered - a.unanswered || b.conversations - a.conversations;
    return {
      period: { from: p.from, to: p.to },
      totals: toResponseRow(rows.find((r) => r.g_person === 1 && r.g_branch === 1) ?? empty),
      byPerson: rows
        .filter((r) => r.g_person === 0 && r.g_branch === 1)
        .map((r) => ({
          personId: r.person_id,
          name: r.person_id ? (pn.get(r.person_id) ?? null) : null,
          ...toResponseRow(r),
        }))
        .sort(byLoad),
      byBranch: rows
        .filter((r) => r.g_branch === 0 && r.g_person === 1)
        .map((r) => ({
          branchId: r.branch_id,
          name: r.branch_id ? (bn.get(r.branch_id) ?? null) : null,
          ...toResponseRow(r),
        }))
        .sort(byLoad),
    };
  }

  /** The conversations behind one number of the report (same cohort, scope and filters), newest first. */
  async list(q: WaResponseListQueryDto, user: AuthUser, max?: number) {
    const p = this.period(q as never);
    const scopeSql = await this.inScope(user, q.branchId);
    const conds: Prisma.Sql[] = [metricCondition(q.metric ?? 'all')];
    if (q.person)
      conds.push(
        q.person === 'none'
          ? Prisma.sql`assigned_to_id IS NULL`
          : Prisma.sql`assigned_to_id = ${q.person}::uuid`,
      );
    if (q.branch)
      conds.push(
        q.branch === 'none'
          ? Prisma.sql`branch_id IS NULL`
          : Prisma.sql`branch_id = ${q.branch}::uuid`,
      );
    const where = Prisma.join(conds, ' AND ');
    const limit = max ?? q.pageSize;
    const offset = max ? 0 : (q.page - 1) * q.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.$queryRaw<ListSqlRow[]>(Prisma.sql`
        WITH ${this.cohort(p, scopeSql)}
        SELECT k.id, k.status, k.started_at, k.first_response_due_at, k.first_responded_at, k.reply_min,
               k.contact_phone, v.firm AS vendor_firm, vc.name AS contact_name,
               k.branch_id, b.name AS branch_name, k.assigned_to_id AS person_id, e.name AS person_name
        FROM (SELECT * FROM cohort WHERE ${where}) k
        LEFT JOIN vendors v ON v.id = k.vendor_id
        LEFT JOIN vendor_contacts vc ON vc.id = k.vendor_contact_id
        LEFT JOIN branches b ON b.id = k.branch_id
        LEFT JOIN employees e ON e.id = k.assigned_to_id
        ORDER BY k.started_at DESC, k.id DESC
        LIMIT ${limit} OFFSET ${offset}`),
      this.prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
        WITH ${this.cohort(p, scopeSql)}
        SELECT count(*)::int AS n FROM cohort WHERE ${where}`),
    ]);
    const n = Number(total[0]?.n ?? 0);
    const data: WaResponseListRow[] = rows.map((r) => ({
      id: r.id,
      vendorFirm: r.vendor_firm,
      contactName: r.contact_name,
      contactPhoneMasked: maskPhone(r.contact_phone),
      status: r.status,
      branch: r.branch_id ? { id: r.branch_id, name: r.branch_name ?? '' } : null,
      assignedTo: r.person_id ? { id: r.person_id, name: r.person_name ?? '' } : null,
      startedAt: r.started_at,
      firstResponseDueAt: r.first_response_due_at,
      firstRespondedAt: r.first_responded_at,
      replyMin: roundMinutes(r.reply_min),
      outcome: outcomeOf({
        firstRespondedAt: r.first_responded_at,
        firstResponseDueAt: r.first_response_due_at,
        status: r.status,
      }),
    }));
    return {
      data,
      meta: {
        page: q.page,
        pageSize: q.pageSize,
        total: n,
        totalPages: Math.max(1, Math.ceil(n / q.pageSize)),
      },
    };
  }

  /** Rows for the Excel export: the whole cohort of the filter, or EXPORT_TOO_LARGE above the register export cap. */
  async exportRows(q: WaResponseListQueryDto, user: AuthUser) {
    const res = await this.list({ ...q, page: 1, pageSize: 100 }, user, EXPORT_MAX_ROWS + 1);
    if (res.data.length > EXPORT_MAX_ROWS)
      throw new AppException('EXPORT_TOO_LARGE', { max: EXPORT_MAX_ROWS });
    return res;
  }
}
