import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { fragmentToSql } from '../analytics/scope-sql';
import { EXPORT_MAX_ROWS } from '../registers/registers.service';
import { maskPhone } from '../whatsapp/message-log.service';
import {
  ADOPTION_ACTIVE_DAYS,
  countsOf,
  stateOf,
  type AdoptionCounts,
  type PhoneOnlyState,
} from './domain/adoption';
import type { AdoptionListQueryDto } from './dto/adoption.dto';

// the vendor master is scoped by onboarding branch (same rule as the vendor list), under the SQL column name
const VENDOR_SCOPE_RULE = { branch: 'onboarding_branch_id' } as const;

interface AggRow {
  g: number;
  branch_id: string | null;
  brokers: number;
  with_app: number;
  active30: number;
}
interface ListRow {
  id: string;
  firm: string;
  code: string | null;
  type: string;
  branch_id: string | null;
  branch_name: string | null;
  last_app_at: Date | null;
  phone_quotes: number;
  last_phone_quote_at: Date | null;
  contact_name: string | null;
  mobile: string | null;
}

export interface PhoneOnlyRow {
  vendorId: string;
  firm: string;
  code: string | null;
  type: string;
  branch: { id: string; name: string } | null;
  state: PhoneOnlyState;
  lastAppActiveAt: Date | null;
  phoneQuotes: number;
  lastPhoneQuoteAt: Date | null;
  contactName: string | null;
  /** Full number only for callers with `finder.contact`; masked otherwise. */
  phone: string | null;
  phoneMasked: boolean;
}

/** App adoption report (US-M13-13 criteria 3 and 4; the phone-only list is the one US-M06-13 describes). */
@Injectable()
export class AdoptionReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  private async brokersCte(user: AuthUser, now: Date): Promise<Prisma.Sql> {
    const scopeSql = fragmentToSql(await this.scope.fragment(user, VENDOR_SCOPE_RULE), 'v');
    return Prisma.sql`
      brokers AS (
        SELECT v.id, v.firm, v.code, v.type::text AS type, v.onboarding_branch_id AS branch_id,
          (SELECT max(d.last_seen_at)
             FROM devices d
             JOIN users u ON u.id = d.user_id AND u.type::text = 'VENDOR'
             JOIN vendor_contacts vc ON vc.id = u.vendor_contact_id
            WHERE vc.vendor_id = v.id AND d.revoked_at IS NULL AND d.app_flavor = 'partner') AS last_app_at,
          ${new Date(now.getTime() - ADOPTION_ACTIVE_DAYS * 86_400_000)}::timestamptz AS cutoff
        FROM vendors v
        WHERE v.deleted_at IS NULL AND v.is_active AND v.status::text = 'ACTIVE'
          AND v.type::text IN ('BROKER', 'BROKER_OWNER') AND ${scopeSql}
      )`;
  }

  async byBranch(user: AuthUser, now = new Date()) {
    const rows = await this.prisma.$queryRaw<AggRow[]>(Prisma.sql`
      WITH ${await this.brokersCte(user, now)}
      SELECT GROUPING(branch_id)::int AS g, branch_id,
             count(*)::int AS brokers,
             (count(*) FILTER (WHERE last_app_at IS NOT NULL))::int AS with_app,
             (count(*) FILTER (WHERE last_app_at >= cutoff))::int AS active30
      FROM brokers GROUP BY GROUPING SETS ((), (branch_id))`);
    const ids = rows.filter((r) => r.g === 0 && r.branch_id).map((r) => r.branch_id!);
    const names = new Map(
      (
        await this.prisma.branch.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      ).map((b) => [b.id, b.name]),
    );
    const total = rows.find((r) => r.g === 1);
    return {
      activeDays: ADOPTION_ACTIVE_DAYS,
      totals: countsOf(total ?? { brokers: 0, with_app: 0, active30: 0 }),
      byBranch: rows
        .filter((r) => r.g === 0)
        .map((r) => ({
          branchId: r.branch_id,
          name: r.branch_id ? (names.get(r.branch_id) ?? null) : null,
          ...countsOf(r),
        }))
        .sort(
          (a, b) => b.phoneOnly - a.phoneOnly || (a.name ?? '').localeCompare(b.name ?? ''),
        ) as (AdoptionCounts & {
        branchId: string | null;
        name: string | null;
      })[],
    };
  }

  async phoneOnly(user: AuthUser, q: AdoptionListQueryDto, max?: number, now = new Date()) {
    const conds: Prisma.Sql[] = [Prisma.sql`(k.last_app_at IS NULL OR k.last_app_at < k.cutoff)`];
    if (q.state === 'NO_APP') conds.push(Prisma.sql`k.last_app_at IS NULL`);
    if (q.state === 'INACTIVE_30D') conds.push(Prisma.sql`k.last_app_at IS NOT NULL`);
    if (q.branch)
      conds.push(
        q.branch === 'none'
          ? Prisma.sql`k.branch_id IS NULL`
          : Prisma.sql`k.branch_id = ${q.branch}::uuid`,
      );
    if (q.q?.trim()) {
      const like = `%${q.q.trim().replace(/[%_\\]/g, '\\$&')}%`;
      conds.push(Prisma.sql`(k.firm ILIKE ${like} OR k.code ILIKE ${like})`);
    }
    const where = Prisma.join(conds, ' AND ');
    const cte = await this.brokersCte(user, now);
    const limit = max ?? q.pageSize;
    const offset = max ? 0 : (q.page - 1) * q.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.$queryRaw<ListRow[]>(Prisma.sql`
        WITH ${cte}
        SELECT k.id::text AS id, k.firm, k.code, k.type, k.branch_id::text AS branch_id, b.name AS branch_name, k.last_app_at,
               (SELECT count(*) FROM quotes qq WHERE qq.vendor_id = k.id AND qq.source::text = 'PHONE')::int AS phone_quotes,
               (SELECT max(qq.received_at) FROM quotes qq WHERE qq.vendor_id = k.id AND qq.source::text = 'PHONE') AS last_phone_quote_at,
               c.name AS contact_name, c.mobile
        FROM brokers k
        LEFT JOIN branches b ON b.id = k.branch_id
        LEFT JOIN LATERAL (
          SELECT vc.name, vc.mobile FROM vendor_contacts vc
          WHERE vc.vendor_id = k.id AND vc.is_active
          ORDER BY vc.is_primary DESC, vc.created_at ASC LIMIT 1) c ON TRUE
        WHERE ${where}
        ORDER BY k.firm ASC, k.id ASC
        LIMIT ${limit} OFFSET ${offset}`),
      this.prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
        WITH ${cte} SELECT count(*)::int AS n FROM brokers k WHERE ${where}`),
    ]);
    const showPhone = user.permissions.has('finder.contact');
    const n = Number(total[0]?.n ?? 0);
    const data: PhoneOnlyRow[] = rows.map((r) => ({
      vendorId: r.id,
      firm: r.firm,
      code: r.code,
      type: r.type,
      branch: r.branch_id ? { id: r.branch_id, name: r.branch_name ?? '' } : null,
      state: stateOf(r.last_app_at),
      lastAppActiveAt: r.last_app_at,
      phoneQuotes: Number(r.phone_quotes),
      lastPhoneQuoteAt: r.last_phone_quote_at,
      contactName: r.contact_name,
      phone: r.mobile ? (showPhone ? r.mobile : maskPhone(r.mobile)) : null,
      phoneMasked: !showPhone,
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

  /** Every row of the filter, or EXPORT_TOO_LARGE when there are more than the register export cap (never a silent cut). */
  async exportRows(user: AuthUser, q: AdoptionListQueryDto) {
    const res = await this.phoneOnly(user, { ...q, page: 1, pageSize: 100 }, EXPORT_MAX_ROWS + 1);
    if (res.data.length > EXPORT_MAX_ROWS)
      throw new AppException('EXPORT_TOO_LARGE', { max: EXPORT_MAX_ROWS });
    return res;
  }
}
