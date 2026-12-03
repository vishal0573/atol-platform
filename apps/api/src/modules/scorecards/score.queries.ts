import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EMPTY_VENDOR, EMPTY_WORK, VendorCounts, WorkCounts } from './domain/formula';

type Row = Record<string, unknown>;
const n = (v: unknown): number => Number(v ?? 0);
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export type WorkBy = 'employee' | 'branch';

interface Range {
  /** Inclusive start, exclusive end. */
  from: Date;
  to: Date;
  /** Restrict to these subjects (on-demand refresh of one entity). */
  ids?: string[];
}

/**
 * Raw counts behind the scorecards (ATOL-601). One grouped query per source for all subjects at once, so the nightly
 * job costs a handful of queries, and a refresh of one entity filters on its id. Every count has an explicit definition
 * (see docs/product/modules/M10 and the decision log D-55):
 *
 * - tasks: tasks created in the period and assigned to the employee (their branch), cancelled ones left out;
 *   acknowledged on time = acknowledged at or before the ack due time; breach = overdue flag or completed after due.
 * - requirements: placements and vendor-quoted enquiries (SINGLE, MULTIPLE) created in the period, drafts left out;
 *   "3+ quotes" = at least 3 different vendors with a live quote (submitted, selected or not selected).
 * - placement success = placed / (placed + partly placed + failed); enquiry rate sent in time = in time / with a first quote.
 */
@Injectable()
export class ScoreQueries {
  constructor(private readonly prisma: PrismaService) {}

  private idFilter(col: string, ids?: string[]): Prisma.Sql {
    return ids ? Prisma.sql`AND ${Prisma.raw(col)} = ANY(${ids}::uuid[])` : Prisma.empty;
  }

  async work(by: WorkBy, r: Range): Promise<Map<string, WorkCounts>> {
    const out = new Map<string, WorkCounts>();
    const get = (id: string): WorkCounts => {
      let c = out.get(id);
      if (!c) {
        c = { ...EMPTY_WORK };
        out.set(id, c);
      }
      return c;
    };
    const emp = by === 'employee';
    const taskCol = emp ? 'assignee_id' : 'branch_id';
    const ownCol = emp ? 'owner_id' : 'branch_id';

    const tasks = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(taskCol)}::text AS id,
        count(*)::int AS tasks,
        count(*) FILTER (WHERE ack_due_at IS NOT NULL AND (acknowledged_at IS NOT NULL OR ack_due_at < now()))::int AS ack_eligible,
        count(*) FILTER (WHERE ack_due_at IS NOT NULL AND acknowledged_at IS NOT NULL AND acknowledged_at <= ack_due_at)::int AS ack_on_time,
        count(*) FILTER (WHERE overdue OR (completed_at IS NOT NULL AND completed_at > due_at))::int AS breaches,
        count(*) FILTER (WHERE escalation_level > 0)::int AS escalations,
        COALESCE(sum(paused_total_sec), 0)::bigint AS paused_sec,
        percentile_cont(0.5) WITHIN GROUP (
          ORDER BY GREATEST(extract(epoch FROM acknowledged_at - created_at) - paused_total_sec, 0)
        ) FILTER (WHERE acknowledged_at IS NOT NULL) AS median_ack
      FROM tasks
      WHERE status <> 'CANCELLED' AND created_at >= ${r.from} AND created_at < ${r.to}
        ${this.idFilter(taskCol, r.ids)}
      GROUP BY 1`;
    for (const t of tasks) {
      const c = get(String(t['id']));
      c.tasks = n(t['tasks']);
      c.ackEligible = n(t['ack_eligible']);
      c.ackOnTime = n(t['ack_on_time']);
      c.breaches = n(t['breaches']);
      c.escalations = n(t['escalations']);
      c.pausedSec = n(t['paused_sec']);
      c.medianAckSec = nn(t['median_ack']);
    }

    const quoteCount = (reqCol: 'placement_id' | 'enquiry_id', alias: string) =>
      Prisma.raw(
        `(SELECT count(DISTINCT q.vendor_id) FROM quotes q WHERE q.${reqCol} = ${alias}.id AND q.status IN ('SUBMITTED','SELECTED','NOT_SELECTED'))`,
      );
    const recipientCount = (reqCol: 'placement_id' | 'enquiry_id', alias: string) =>
      Prisma.raw(
        `(SELECT count(*) FROM requirement_recipients rr WHERE rr.${reqCol} = ${alias}.id AND rr.kind = 'VENDOR' AND rr.delivery_status <> 'SUPPRESSED')`,
      );
    const reqs = await this.prisma.$queryRaw<Row[]>`
      SELECT r.k::text AS id, count(*)::int AS requirements,
        count(*) FILTER (WHERE r.q >= 3)::int AS quoted3, COALESCE(sum(r.b), 0)::int AS brokers
      FROM (
        SELECT p.${Prisma.raw(ownCol)} AS k, ${quoteCount('placement_id', 'p')} AS q, ${recipientCount('placement_id', 'p')} AS b
        FROM placements p
        WHERE p.deleted_at IS NULL AND p.status <> 'DRAFT' AND p.created_at >= ${r.from} AND p.created_at < ${r.to}
          ${this.idFilter(`p.${ownCol}`, r.ids)}
        UNION ALL
        SELECT e.${Prisma.raw(ownCol)} AS k, ${quoteCount('enquiry_id', 'e')} AS q, ${recipientCount('enquiry_id', 'e')} AS b
        FROM enquiries e
        WHERE e.deleted_at IS NULL AND e.status NOT IN ('DRAFT', 'SCHEDULED') AND e.type IN ('SINGLE', 'MULTIPLE')
          AND e.created_at >= ${r.from} AND e.created_at < ${r.to}
          ${this.idFilter(`e.${ownCol}`, r.ids)}
      ) r GROUP BY 1`;
    for (const x of reqs) {
      const c = get(String(x['id']));
      c.requirements = n(x['requirements']);
      c.quoted3Plus = n(x['quoted3']);
      c.brokersContacted = n(x['brokers']);
    }

    const plc = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(ownCol)}::text AS id,
        count(*) FILTER (WHERE status IN ('FULLY_PLACED', 'COMPLETED'))::int AS placed,
        count(*) FILTER (WHERE status = 'PARTIALLY_PLACED')::int AS partial,
        count(*) FILTER (WHERE status = 'FAILED')::int AS failed
      FROM placements
      WHERE deleted_at IS NULL AND status <> 'DRAFT' AND created_at >= ${r.from} AND created_at < ${r.to}
        ${this.idFilter(ownCol, r.ids)}
      GROUP BY 1`;
    for (const x of plc) {
      const c = get(String(x['id']));
      c.placed = n(x['placed']);
      c.partial = n(x['partial']);
      c.failed = n(x['failed']);
    }

    const enq = await this.prisma.$queryRaw<Row[]>`
      SELECT ${Prisma.raw(ownCol)}::text AS id, count(*)::int AS received,
        count(*) FILTER (WHERE first_quote_at IS NOT NULL)::int AS good_rate,
        count(*) FILTER (WHERE rate_sent_at IS NOT NULL AND NOT rate_sent_late)::int AS in_time,
        count(*) FILTER (WHERE status = 'CONVERTED')::int AS converted,
        count(*) FILTER (WHERE status = 'CLOSED_LOST')::int AS lost
      FROM enquiries
      WHERE deleted_at IS NULL AND status NOT IN ('DRAFT', 'SCHEDULED')
        AND created_at >= ${r.from} AND created_at < ${r.to}
        ${this.idFilter(ownCol, r.ids)}
      GROUP BY 1`;
    for (const x of enq) {
      const c = get(String(x['id']));
      c.enquiriesReceived = n(x['received']);
      c.goodRate = n(x['good_rate']);
      c.rateSentInTime = n(x['in_time']);
      c.converted = n(x['converted']);
      c.lost = n(x['lost']);
    }

    const fb = await this.prisma.$queryRaw<Row[]>`
      SELECT p.${Prisma.raw(ownCol)}::text AS id, sum(cf.rating)::int AS s, count(*)::int AS n
      FROM client_feedbacks cf JOIN placements p ON p.id = cf.placement_id
      WHERE cf.received_at >= ${r.from} AND cf.received_at < ${r.to}
        ${this.idFilter(`p.${ownCol}`, r.ids)}
      GROUP BY 1`;
    for (const x of fb) {
      const c = get(String(x['id']));
      c.ratingSum = n(x['s']);
      c.ratingN = n(x['n']);
    }
    return out;
  }

  /** Vendor counts: requirements received, quoted, response time, trips, back-outs, price position, client rating. */
  async vendors(r: Range): Promise<Map<string, VendorCounts>> {
    const out = new Map<string, VendorCounts>();
    const get = (id: string): VendorCounts => {
      let c = out.get(id);
      if (!c) {
        c = { ...EMPTY_VENDOR };
        out.set(id, c);
      }
      return c;
    };
    const recv = await this.prisma.$queryRaw<Row[]>`
      SELECT rr.vendor_id::text AS id, count(*)::int AS received, count(fq.first_at)::int AS quoted,
        percentile_cont(0.5) WITHIN GROUP (
          ORDER BY extract(epoch FROM fq.first_at - COALESCE(rr.sent_at, rr.created_at))
        ) FILTER (WHERE fq.first_at IS NOT NULL AND fq.first_at >= COALESCE(rr.sent_at, rr.created_at)) AS median_sec
      FROM requirement_recipients rr
      LEFT JOIN LATERAL (
        SELECT min(x.received_at) AS first_at FROM (
          SELECT q.received_at FROM quotes q
            WHERE q.vendor_id = rr.vendor_id AND q.placement_id = rr.placement_id AND q.status <> 'DECLINED'
          UNION ALL
          SELECT q.received_at FROM quotes q
            WHERE q.vendor_id = rr.vendor_id AND q.enquiry_id = rr.enquiry_id AND q.status <> 'DECLINED'
        ) x
      ) fq ON true
      WHERE rr.kind = 'VENDOR' AND rr.vendor_id IS NOT NULL AND rr.delivery_status <> 'SUPPRESSED'
        AND rr.created_at >= ${r.from} AND rr.created_at < ${r.to}
        ${this.idFilter('rr.vendor_id', r.ids)}
      GROUP BY 1`;
    for (const x of recv) {
      const c = get(String(x['id']));
      c.received = n(x['received']);
      c.quoted = n(x['quoted']);
      c.medianResponseSec = nn(x['median_sec']);
    }
    const trips = await this.prisma.$queryRaw<Row[]>`
      SELECT vendor_id::text AS id,
        count(*) FILTER (WHERE status IN ('CONFIRMED', 'COMPLETED') AND confirmed_at >= ${r.from} AND confirmed_at < ${r.to})::int AS trips,
        count(*) FILTER (WHERE status = 'COMPLETED' AND confirmed_at >= ${r.from} AND confirmed_at < ${r.to})::int AS completed,
        count(*) FILTER (WHERE status = 'BACKED_OUT' AND backed_out_at >= ${r.from} AND backed_out_at < ${r.to})::int AS backed_out,
        count(*) FILTER (WHERE status = 'BACKED_OUT' AND confirmed_at IS NOT NULL
          AND backed_out_at >= ${r.from} AND backed_out_at < ${r.to})::int AS backed_after
      FROM placement_allocations
      WHERE vendor_id IS NOT NULL AND source <> 'OWN_FLEET'
        AND ((confirmed_at >= ${r.from} AND confirmed_at < ${r.to}) OR (backed_out_at >= ${r.from} AND backed_out_at < ${r.to}))
        ${this.idFilter('vendor_id', r.ids)}
      GROUP BY 1`;
    for (const x of trips) {
      const c = get(String(x['id']));
      c.trips = n(x['trips']);
      c.completed = n(x['completed']);
      c.backedOut = n(x['backed_out']);
      c.backedOutAfterConfirm = n(x['backed_after']);
    }
    const price = await this.prisma.$queryRaw<Row[]>`
      WITH best AS (
        SELECT q.vendor_id, COALESCE(q.placement_id, q.enquiry_id) AS req, min(q.rate_paise) AS best
        FROM quotes q
        WHERE q.status IN ('SUBMITTED', 'SELECTED', 'NOT_SELECTED') AND q.received_at >= ${r.from} AND q.received_at < ${r.to}
          AND COALESCE(q.placement_id, q.enquiry_id) IS NOT NULL
        GROUP BY 1, 2
      ), m AS (
        SELECT b.*, min(b.best) OVER (PARTITION BY b.req) AS lo, count(*) OVER (PARTITION BY b.req) AS cnt FROM best b
      )
      SELECT vendor_id::text AS id, count(*) FILTER (WHERE cnt >= 2)::int AS comparable,
        count(*) FILTER (WHERE cnt >= 2 AND best <= lo * 1.05)::int AS competitive
      FROM m WHERE TRUE ${this.idFilter('vendor_id', r.ids)} GROUP BY 1`;
    for (const x of price) {
      const c = get(String(x['id']));
      c.comparable = n(x['comparable']);
      c.competitive = n(x['competitive']);
    }
    const fb = await this.prisma.$queryRaw<Row[]>`
      SELECT pa.vendor_id::text AS id, sum(cf.rating)::int AS s, count(*)::int AS n
      FROM client_feedbacks cf
      JOIN (SELECT DISTINCT placement_id, vendor_id FROM placement_allocations
            WHERE vendor_id IS NOT NULL AND status IN ('CONFIRMED', 'COMPLETED')) pa ON pa.placement_id = cf.placement_id
      WHERE cf.received_at >= ${r.from} AND cf.received_at < ${r.to} ${this.idFilter('pa.vendor_id', r.ids)}
      GROUP BY 1`;
    for (const x of fb) {
      const c = get(String(x['id']));
      c.ratingSum = n(x['s']);
      c.ratingN = n(x['n']);
    }
    return out;
  }
}
