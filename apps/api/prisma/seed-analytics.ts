/* Synthetic history for the analytics views (ATOL-520): 24 months of enquiries, placements, allocations, quotes, rate
 * history and message cost for the seeded branches. Deterministic (every value is a hash of the row key, no random()),
 * idempotent (fixed ids, ON CONFLICT DO NOTHING) and tagged (`ANL-` numbers and codes) so `cleanupAnalytics` removes it.
 * Local / performance use only, never production.
 *
 *   pnpm db:seed-analytics                       # 24 months ending 2026-11-30, 8 enquiries per branch and day
 *   pnpm db:seed-analytics -- --months 6 --per-day 3 --anchor 2026-12-01
 */
import { Prisma, PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided */
}

export interface AnalyticsSeedOptions {
  /** Months of history before `anchor`. */
  months: number;
  /** Day after the last generated day (fixed so the data set never depends on today's date). */
  anchor: string;
  /** Enquiry slots per branch and day (about 90 percent are filled). */
  perDay: number;
  /** Standalone placement slots per branch and day. */
  placementsPerDay: number;
}

export const DEFAULT_ANALYTICS_SEED: AnalyticsSeedOptions = {
  months: 24,
  anchor: '2026-12-01',
  perDay: 8,
  placementsPerDay: 5,
};

export interface AnalyticsSeedSummary {
  enquiries: number;
  placements: number;
  allocations: number;
  rateHistory: number;
  quotes: number;
  messages: number;
  ms: number;
}

const CLIENTS = 20;
const VENDORS = 60;
const EMPLOYEES_PER_BRANCH = 2;
const TAG = 'ANL';

const startOf = (anchor: string, months: number): string => {
  const d = new Date(`${anchor}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
};

/** Removes everything this seed created (child rows first). */
export async function cleanupAnalytics(prisma: PrismaClient): Promise<void> {
  const q = (s: Prisma.Sql) => prisma.$executeRaw(s);
  await q(
    Prisma.sql`DELETE FROM rate_history WHERE placement_id IN (SELECT id FROM placements WHERE number LIKE 'ANL-%')`,
  );
  await q(Prisma.sql`DELETE FROM messages WHERE idempotency_key LIKE 'anl-m-%'`);
  await q(Prisma.sql`DELETE FROM quotes WHERE client_request_id LIKE 'anl-q-%'`);
  await q(
    Prisma.sql`DELETE FROM placement_allocations WHERE placement_id IN (SELECT id FROM placements WHERE number LIKE 'ANL-%')`,
  );
  await q(Prisma.sql`DELETE FROM placements WHERE number LIKE 'ANL-%'`);
  await q(
    Prisma.sql`DELETE FROM enquiry_lines WHERE enquiry_id IN (SELECT id FROM enquiries WHERE number LIKE 'ANL-%')`,
  );
  await q(Prisma.sql`DELETE FROM enquiries WHERE number LIKE 'ANL-%'`);
  await q(
    Prisma.sql`DELETE FROM vendor_contacts WHERE vendor_id IN (SELECT id FROM vendors WHERE code LIKE 'ANL-%')`,
  );
  await q(Prisma.sql`DELETE FROM vendors WHERE code LIKE 'ANL-%'`);
  await q(Prisma.sql`DELETE FROM clients WHERE code LIKE 'ANL-%'`);
  await q(Prisma.sql`DELETE FROM employees WHERE code LIKE 'ANL-%'`);
}

async function ensureMasters(prisma: PrismaClient) {
  const branches = await prisma.branch.findMany({
    orderBy: { code: 'asc' },
    select: { id: true, code: true },
  });
  if (!branches.length) throw new Error('Run the base seed first (no branches)');
  const template = await prisma.employee.findFirstOrThrow({
    where: { email: 'exec.mumbai@atol.local' },
    select: { verticalId: true, designationId: true },
  });
  const employees: string[] = [];
  for (const b of branches) {
    for (let i = 1; i <= EMPLOYEES_PER_BRANCH; i++) {
      const code = `${TAG}-E-${b.code}-${i}`;
      const e = await prisma.employee.upsert({
        where: { code },
        create: {
          code,
          name: `Analytics ${b.code} ${i}`,
          mobile: `9170${String(branches.indexOf(b) * 10 + i).padStart(7, '0')}`.slice(0, 12),
          email: `${code.toLowerCase()}@analytics.invalid`,
          verticalId: template.verticalId,
          designationId: template.designationId,
          scopeType: 'BRANCH',
          scopeId: b.id,
          homeBranchId: b.id,
        },
        update: {},
        select: { id: true },
      });
      employees.push(e.id);
    }
  }
  for (let i = 1; i <= CLIENTS; i++) {
    const code = `${TAG}-C-${String(i).padStart(2, '0')}`;
    await prisma.client.upsert({
      where: { code },
      create: { code, name: `Analytics Client ${i}` },
      update: {},
    });
  }
  for (let i = 1; i <= VENDORS; i++) {
    const code = `${TAG}-V-${String(i).padStart(3, '0')}`;
    const type = (['BROKER', 'OWNER', 'BROKER_OWNER'] as const)[i % 3] as
      'BROKER' | 'OWNER' | 'BROKER_OWNER';
    const v = await prisma.vendor.upsert({
      where: { code },
      create: {
        code,
        type,
        firm: `Analytics Transport ${i}`,
        status: 'ACTIVE',
        appStatus: i % 2 ? 'ACTIVE' : 'NOT_INVITED',
        score: 50 + (i % 45),
      },
      update: {},
      select: { id: true },
    });
    const mobile = `9180${String(i).padStart(8, '0')}`;
    await prisma.vendorContact.upsert({
      where: { mobile },
      create: {
        vendorId: v.id,
        name: `Analytics Contact ${i}`,
        mobile,
        whatsapp: mobile,
        isPrimary: true,
      },
      update: {},
    });
  }
  const routes = await prisma.route.findMany({
    where: { isActive: true },
    orderBy: [{ origin: { name: 'asc' } }, { destination: { name: 'asc' } }],
    take: 12,
    select: { id: true },
  });
  const vehicleTypes = await prisma.vehicleType.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    take: 6,
    select: { id: true },
  });
  if (!routes.length || !vehicleTypes.length)
    throw new Error('Run the base seed first (no routes or vehicle types)');
  const reasons = await prisma.reasonCode.findMany({
    where: { isActive: true, type: { in: ['LOST', 'FAIL'] } },
    orderBy: [{ type: 'asc' }, { code: 'asc' }],
  });
  const lost = reasons.filter((r) => r.type === 'LOST');
  const lostRnu = lost.find((r) => r.code === 'RATE_NOT_UPDATED') ?? lost[0];
  const lostOther = lost.filter((r) => r.id !== lostRnu?.id);
  const failed = reasons.filter((r) => r.type === 'FAIL');
  const clients = (
    await prisma.client.findMany({
      where: { code: { startsWith: `${TAG}-` } },
      orderBy: { code: 'asc' },
      select: { id: true },
    })
  ).map((c) => c.id);
  const vendors = await prisma.vendor.findMany({
    where: { code: { startsWith: `${TAG}-V-` } },
    orderBy: { code: 'asc' },
    select: { id: true, type: true },
  });
  const emps = await prisma.employee.findMany({
    where: { code: { startsWith: `${TAG}-E-` } },
    orderBy: { code: 'asc' },
    select: { id: true, homeBranchId: true },
  });
  // employees per branch in branch order: [b1e1, b1e2, b2e1, ...]
  const empByBranch = branches.flatMap((b) =>
    emps.filter((e) => e.homeBranchId === b.id).map((e) => e.id),
  );
  void employees;
  return {
    branches: branches.map((b) => b.id),
    employees: empByBranch,
    clients,
    vendors: vendors.map((v) => v.id),
    vendorTypes: vendors.map((v) => v.type),
    routes: routes.map((r) => r.id),
    vehicleTypes: vehicleTypes.map((v) => v.id),
    lostRnu: lostRnu?.id ?? null,
    lostOther: lostOther.map((r) => r.id),
    failed: failed.map((r) => r.id),
  };
}

/** Generates the history; safe to run again (existing rows are kept, nothing is duplicated). */
export async function seedAnalytics(
  prisma: PrismaClient,
  options: Partial<AnalyticsSeedOptions> = {},
): Promise<AnalyticsSeedSummary> {
  const o = { ...DEFAULT_ANALYTICS_SEED, ...options };
  const t0 = Date.now();
  const m = await ensureMasters(prisma);
  const start = startOf(o.anchor, o.months);
  const end = new Date(`${o.anchor}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  const last = end.toISOString().slice(0, 10);
  const lostOther = m.lostOther.length ? m.lostOther : [m.lostRnu ?? m.failed[0]];
  const failedReasons = m.failed.length ? m.failed : [m.lostRnu];
  const EMP = Prisma.sql`${m.employees}::uuid[]`;
  const exec = (s: Prisma.Sql) => prisma.$executeRaw(s);
  // md5-derived ids with valid UUID version 4 / variant bits: the API validates path ids with IsUUID (D-LT-7), a plain
  // md5()::uuid has version nibble 0-f and answers 422 on the detail endpoints
  await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION anl_uuid(t text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
    $$ SELECT overlay(overlay(md5(t) placing '4' from 13) placing '8' from 17)::uuid $$`);

  // ---- days x branches x slots; h is a stable hash of the slot key, every random-looking choice derives from it
  const slots = (kind: string, perDay: number) => Prisma.sql`
    SELECT d.day::date AS day, b.ord AS bord, b.id AS branch_id, k,
           (abs(hashtextextended('${Prisma.raw(kind)}' || d.day::text || ':' || b.ord || ':' || k, 7)) % 1000003)::bigint AS h
    FROM generate_series(${start}::date, ${last}::date, interval '1 day') AS d(day)
    CROSS JOIN unnest(${m.branches}::uuid[]) WITH ORDINALITY AS b(id, ord)
    CROSS JOIN generate_series(1, ${perDay}) AS k`;

  const enquiries = await exec(Prisma.sql`
    WITH s AS (${slots('e', o.perDay)}),
    e AS (
      SELECT s.*, (h % 100)::int AS u, ((h / 100) % 100)::int AS u2,
             ((s.day + make_interval(hours => 9 + (h % 9)::int)) AT TIME ZONE 'Asia/Kolkata') AS created_at
      FROM s WHERE h % 10 <> 0
    )
    INSERT INTO enquiries (id, number, type, client_id, branch_id, owner_id, status, created_at, updated_at, posted_at,
                           first_quote_at, rate_sent_at, rate_sent_late, outcome, reason_id, closed_at, quote_deadline_at, rate_due_at)
    SELECT anl_uuid('anl-e-' || day::text || ':' || bord || ':' || k),
           'ANL-E-' || to_char(day, 'YYMMDD') || bord || k,
           (CASE WHEN u2 < 10 THEN 'RFQ' WHEN u2 < 15 THEN 'CONTRACT' WHEN u2 < 30 THEN 'MULTIPLE' ELSE 'SINGLE' END)::"EnquiryType",
           (${m.clients}::uuid[])[1 + (h % ${m.clients.length})::int],
           branch_id,
           (${EMP})[1 + ((bord - 1) * ${EMPLOYEES_PER_BRANCH} + (h % ${EMPLOYEES_PER_BRANCH}))::int],
           (CASE
              WHEN u < 8 THEN 'EXPIRED'
              WHEN u < 12 THEN 'CANCELLED'
              WHEN u < 40 THEN (CASE WHEN day < ${o.anchor}::date - 8 THEN 'CLOSED_LOST' ELSE 'RATE_NOT_UPDATED' END)
              WHEN day >= ${o.anchor}::date - 3 THEN 'RATE_SENT_TO_CLIENT'
              WHEN u < 60 THEN 'CLOSED_LOST'
              WHEN u < 90 THEN 'CONVERTED'
              WHEN u < 95 THEN 'CLOSED_WON'
              ELSE 'CLOSED_NO_RESPONSE' END)::"EnquiryStatus",
           created_at, created_at, created_at,
           CASE WHEN u >= 12 THEN created_at + interval '2 hours' END,
           CASE WHEN u >= 40 THEN created_at + interval '5 hours' END,
           u >= 40 AND u < 46,
           CASE WHEN u >= 40 AND u < 60 AND day < ${o.anchor}::date - 3 THEN 'LOST'::"EnquiryOutcome"
                WHEN u >= 40 AND u < 90 AND u >= 60 THEN 'WON'::"EnquiryOutcome"
                WHEN u >= 90 AND u < 95 THEN 'WON'::"EnquiryOutcome"
                WHEN u >= 95 THEN 'NO_RESPONSE'::"EnquiryOutcome" END,
           CASE WHEN u >= 12 AND u < 40 AND day < ${o.anchor}::date - 8 THEN ${m.lostRnu}::uuid
                WHEN u >= 40 AND u < 60 AND day < ${o.anchor}::date - 3
                  THEN (${lostOther}::uuid[])[1 + (u2 % ${lostOther.length})::int] END,
           CASE WHEN (u >= 12 AND u < 40 AND day < ${o.anchor}::date - 8) OR (u >= 40 AND u < 60 AND day < ${o.anchor}::date - 3)
                  OR u >= 90 THEN created_at + interval '8 days' END,
           created_at + interval '6 hours', created_at + interval '6 hours'
    FROM e
    ON CONFLICT (id) DO NOTHING`);

  await exec(Prisma.sql`
    INSERT INTO enquiry_lines (id, enquiry_id, line_no, route_id, vehicle_type_id, qty, created_at, updated_at)
    SELECT anl_uuid(e.id::text || 'l1'), e.id, 1,
           (${m.routes}::uuid[])[1 + (abs(hashtextextended(e.id::text, 3)) % ${m.routes.length})::int],
           (${m.vehicleTypes}::uuid[])[1 + (abs(hashtextextended(e.id::text, 5)) % ${m.vehicleTypes.length})::int],
           1 + (abs(hashtextextended(e.id::text, 9)) % 3)::int, e.created_at, e.created_at
    FROM enquiries e WHERE e.number LIKE 'ANL-E-%'
    ON CONFLICT (enquiry_id, line_no) DO NOTHING`);

  // base rate (paise) of a route x vehicle type; a vendor quotes 90 to 120 percent of it
  const base = (r: string, v: string) =>
    Prisma.sql`(800000 + ((array_position(${m.routes}::uuid[], ${Prisma.raw(r)}) * 37 + array_position(${m.vehicleTypes}::uuid[], ${Prisma.raw(v)}) * 53) % 20) * 50000)`;

  // placements converted from enquiries (one per converted enquiry) and standalone ones
  const placementCols = Prisma.sql`
    id, number, enquiry_id, enquiry_line_id, client_id, branch_id, owner_id, route_id, vehicle_type_id, qty_required, qty_confirmed,
    status, loading_at, posted_at, quote_deadline_at, deadline_at, client_rate_paise, reason_id, overdue, closed_at, created_at, updated_at`;
  const placementStatus = (day: string, u: string) => Prisma.sql`
    (CASE
       WHEN ${Prisma.raw(day)} >= ${o.anchor}::date - 3 THEN (CASE ${Prisma.raw(u)} % 3 WHEN 0 THEN 'POSTED' WHEN 1 THEN 'QUOTES_RECEIVED' ELSE 'VENDOR_SELECTED' END)
       WHEN ${Prisma.raw(u)} < 60 THEN 'COMPLETED'
       WHEN ${Prisma.raw(u)} < 66 THEN 'PARTIALLY_PLACED'
       WHEN ${Prisma.raw(u)} < 80 THEN 'FAILED'
       WHEN ${Prisma.raw(u)} < 86 THEN 'CANCELLED'
       ELSE 'COMPLETED' END)`;

  await exec(Prisma.sql`
    WITH c AS (
      SELECT e.*, l.id AS line_id, l.route_id, l.vehicle_type_id, l.qty,
             (abs(hashtextextended(e.id::text, 11)) % 100)::int AS u,
             (e.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day
      FROM enquiries e JOIN enquiry_lines l ON l.enquiry_id = e.id AND l.line_no = 1
      WHERE e.number LIKE 'ANL-E-%' AND e.status = 'CONVERTED' AND e.created_at < (${o.anchor}::date - 1)::timestamp
    )
    INSERT INTO placements (${placementCols})
    SELECT anl_uuid('anl-p-' || c.id::text), 'ANL-Q-' || substr(c.number, 7), c.id, c.line_id, c.client_id, c.branch_id, c.owner_id,
           c.route_id, c.vehicle_type_id, c.qty,
           CASE WHEN st IN ('COMPLETED') THEN c.qty WHEN st = 'PARTIALLY_PLACED' THEN GREATEST(c.qty - 1, 0) ELSE 0 END,
           st::"PlacementStatus", c.created_at + interval '1 day', c.created_at + interval '1 day', c.created_at + interval '1 day 1 hour',
           c.created_at + interval '1 day 3 hours', round(${base('c.route_id', 'c.vehicle_type_id')} * 1.12 / 100) * 100,
           CASE WHEN st = 'FAILED' THEN (${failedReasons}::uuid[])[1 + (u % ${failedReasons.length})::int] END,
           (st IN ('POSTED','QUOTES_RECEIVED','VENDOR_SELECTED') AND u % 5 = 0),
           CASE WHEN st IN ('COMPLETED','FAILED','CANCELLED') THEN c.created_at + interval '2 days' END,
           c.created_at + interval '1 day', c.created_at + interval '1 day'
    FROM c, LATERAL (SELECT ${placementStatus('c.day', 'c.u')} AS st) s
    ON CONFLICT (id) DO NOTHING`);

  const placements = await exec(Prisma.sql`
    WITH s AS (${slots('p', o.placementsPerDay)}),
    p AS (
      SELECT s.*, (h % 100)::int AS u,
             ((s.day + make_interval(hours => 8 + (h % 10)::int)) AT TIME ZONE 'Asia/Kolkata') AS created_at,
             (${m.routes}::uuid[])[1 + ((h / 7) % ${m.routes.length})::int] AS route_id,
             (${m.vehicleTypes}::uuid[])[1 + ((h / 11) % ${m.vehicleTypes.length})::int] AS vehicle_type_id,
             1 + ((h / 13) % 3)::int AS qty
      FROM s WHERE h % 10 <> 1
    )
    INSERT INTO placements (${placementCols})
    SELECT anl_uuid('anl-p-' || day::text || ':' || bord || ':' || k), 'ANL-P-' || to_char(day, 'YYMMDD') || bord || k, NULL, NULL,
           (${m.clients}::uuid[])[1 + ((h / 3) % ${m.clients.length})::int], branch_id,
           (${EMP})[1 + ((bord - 1) * ${EMPLOYEES_PER_BRANCH} + (h % ${EMPLOYEES_PER_BRANCH}))::int],
           route_id, vehicle_type_id, qty,
           CASE WHEN st = 'COMPLETED' THEN qty WHEN st = 'PARTIALLY_PLACED' THEN GREATEST(qty - 1, 0) ELSE 0 END,
           st::"PlacementStatus", created_at + interval '1 day', created_at, created_at + interval '1 hour', created_at + interval '3 hours',
           round(${base('route_id', 'vehicle_type_id')} * 1.12 / 100) * 100,
           CASE WHEN st = 'FAILED' THEN (${failedReasons}::uuid[])[1 + (u % ${failedReasons.length})::int] END,
           (st IN ('POSTED','QUOTES_RECEIVED','VENDOR_SELECTED') AND u % 5 = 0),
           CASE WHEN st IN ('COMPLETED','FAILED','CANCELLED') THEN created_at + interval '2 days' END,
           created_at, created_at
    FROM p, LATERAL (SELECT ${placementStatus('p.day', 'p.u')} AS st) s
    ON CONFLICT (id) DO NOTHING`);

  // allocation lines for COMPLETED (lines COMPLETED) and PARTIALLY_PLACED (lines CONFIRMED) placements; ~12 percent own fleet
  const allocations = await exec(Prisma.sql`
    WITH l AS (
      SELECT p.*, n AS line_no, (abs(hashtextextended(p.id::text || ':' || n, 17)) % 1000003)::bigint AS h
      FROM placements p CROSS JOIN LATERAL generate_series(1, p.qty_confirmed) AS n
      WHERE p.number LIKE 'ANL-%' AND p.status IN ('COMPLETED', 'PARTIALLY_PLACED')
    ), v AS (
      SELECT l.*, (h % 100)::int AS u,
             1 + ((array_position(${m.routes}::uuid[], l.route_id) * 5 + (h % 9)) % ${m.vendors.length})::int AS vidx
      FROM l
    )
    INSERT INTO placement_allocations (id, placement_id, line_no, source, vendor_id, rate_paise, is_internal_rate, status,
                                       confirmed_at, completed_at, created_at, updated_at)
    SELECT anl_uuid('anl-a-' || v.id::text || ':' || line_no), v.id, line_no,
           (CASE WHEN u < 12 THEN 'OWN_FLEET'
                 ELSE (CASE (${m.vendorTypes}::text[])[vidx] WHEN 'OWNER' THEN 'OWNER' WHEN 'BROKER_OWNER' THEN 'BROKER_OWNER' ELSE 'BROKER' END) END)::"AllocationSource",
           CASE WHEN u < 12 THEN NULL ELSE (${m.vendors}::uuid[])[vidx] END,
           round(${base('v.route_id', 'v.vehicle_type_id')} * (90 + (h % 31)) / 10000.0) * 100,
           u < 12,
           (CASE WHEN v.status = 'COMPLETED' THEN 'COMPLETED' ELSE 'CONFIRMED' END)::"AllocationStatus",
           v.created_at + interval '6 hours',
           CASE WHEN v.status = 'COMPLETED' THEN v.created_at + interval '1 day' END,
           v.created_at + interval '2 hours', v.created_at + interval '2 hours'
    FROM v
    ON CONFLICT (id) DO NOTHING`);

  const rateHistory = await exec(Prisma.sql`
    INSERT INTO rate_history (id, placed_at, placement_id, allocation_id, route_id, vehicle_type_id, vendor_id, branch_id, client_id,
                              rate_paise, qty, source_vehicle, is_internal)
    SELECT anl_uuid('anl-rh-' || a.id::text), a.confirmed_at, p.id, a.id, p.route_id, p.vehicle_type_id, a.vendor_id, p.branch_id, p.client_id,
           a.rate_paise, 1, (CASE a.source WHEN 'OWN_FLEET' THEN 'OWN' ELSE a.source::text END)::"VehicleSource", a.is_internal_rate
    FROM placement_allocations a JOIN placements p ON p.id = a.placement_id
    WHERE p.number LIKE 'ANL-%' AND p.status = 'COMPLETED' AND a.status = 'COMPLETED' AND a.rate_paise IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM rate_history r WHERE r.allocation_id = a.id)`);

  // three quotes per placement (the first is the selected one when the placement went ahead) and two per quoted enquiry
  const quotesP = await exec(Prisma.sql`
    INSERT INTO quotes (id, placement_id, vendor_id, vehicle_type_id, rate_paise, source, status, received_at, client_request_id, created_at, updated_at)
    SELECT anl_uuid('anl-qp-' || p.id::text || ':' || j), p.id,
           (${m.vendors}::uuid[])[1 + ((array_position(${m.routes}::uuid[], p.route_id) * 5 + ((abs(hashtextextended(p.id::text, 19)) + j * 3) % 9)) % ${m.vendors.length})::int],
           p.vehicle_type_id,
           round(${base('p.route_id', 'p.vehicle_type_id')} * (90 + ((abs(hashtextextended(p.id::text || j, 23))) % 31)) / 10000.0) * 100,
           'APP'::"QuoteSource",
           (CASE WHEN j = 1 AND p.status IN ('COMPLETED','PARTIALLY_PLACED','VENDOR_SELECTED') THEN 'SELECTED' ELSE 'NOT_SELECTED' END)::"QuoteStatus",
           p.created_at + make_interval(hours => j), 'anl-q-p-' || p.id::text || ':' || j, p.created_at, p.created_at
    FROM placements p CROSS JOIN generate_series(1, 3) AS j
    WHERE p.number LIKE 'ANL-%' AND p.status <> 'CANCELLED'
    ON CONFLICT (id) DO NOTHING`);
  const quotesE = await exec(Prisma.sql`
    INSERT INTO quotes (id, enquiry_id, enquiry_line_id, vendor_id, vehicle_type_id, rate_paise, source, status, received_at, client_request_id, created_at, updated_at)
    SELECT anl_uuid('anl-qe-' || e.id::text || ':' || j), e.id, l.id,
           (${m.vendors}::uuid[])[1 + ((array_position(${m.routes}::uuid[], l.route_id) * 5 + ((abs(hashtextextended(e.id::text, 29)) + j * 3) % 9)) % ${m.vendors.length})::int],
           l.vehicle_type_id,
           round(${base('l.route_id', 'l.vehicle_type_id')} * (90 + ((abs(hashtextextended(e.id::text || j, 31))) % 31)) / 10000.0) * 100,
           'APP'::"QuoteSource",
           (CASE WHEN j = 1 AND e.status = 'CONVERTED' THEN 'SELECTED' ELSE 'NOT_SELECTED' END)::"QuoteStatus",
           e.first_quote_at + make_interval(mins => j), 'anl-q-e-' || e.id::text || ':' || j, e.created_at, e.created_at
    FROM enquiries e JOIN enquiry_lines l ON l.enquiry_id = e.id AND l.line_no = 1 CROSS JOIN generate_series(1, 2) AS j
    WHERE e.number LIKE 'ANL-E-%' AND e.first_quote_at IS NOT NULL
    ON CONFLICT (id) DO NOTHING`);

  // message cost: three WhatsApp messages per placement, two per enquiry, utility rate 11.5 paise rounded to 12
  const msg = (table: 'placements' | 'enquiries', n: number, type: string) => Prisma.sql`
    INSERT INTO messages (id, channel, recipient_address, idempotency_key, status, billable, cost_category, cost_paise, branch_id,
                          entity_type, entity_id, created_at, updated_at, queued_at, sent_at, delivered_at)
    SELECT anl_uuid('anl-m-' || t.id::text || ':' || j), 'WHATSAPP'::"Channel", '919180000001', 'anl-m-' || t.id::text || ':' || j,
           'DELIVERED'::"DeliveryStatus", TRUE, 'utility', 12, t.branch_id, ${type}, t.id,
           t.created_at + make_interval(mins => j), t.created_at + make_interval(mins => j), t.created_at + make_interval(mins => j),
           t.created_at + make_interval(mins => j), t.created_at + make_interval(mins => j)
    FROM ${Prisma.raw(table)} t CROSS JOIN generate_series(1, ${n}::int) AS j
    WHERE t.number LIKE 'ANL-%'
    ON CONFLICT (id) DO NOTHING`;
  const m1 = await exec(msg('placements', 3, 'Placement'));
  const m2 = await exec(msg('enquiries', 2, 'Enquiry'));

  return {
    enquiries,
    placements,
    allocations,
    rateHistory,
    quotes: quotesP + quotesE,
    messages: m1 + m2,
    ms: Date.now() - t0,
  };
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  // eslint-disable-next-line no-restricted-syntax -- standalone script, no Nest config here
  if (process.env.APP_ENV === 'production' && !process.argv.includes('--clean')) {
    throw new Error('Synthetic analytics history is refused on APP_ENV=production.');
  }
  const prisma = new PrismaClient();
  try {
    if (process.argv.includes('--clean')) {
      await cleanupAnalytics(prisma);
      console.log('Analytics seed data removed');
      return;
    }
    const opts: Partial<AnalyticsSeedOptions> = {};
    if (arg('months')) opts.months = Number(arg('months'));
    if (arg('anchor')) opts.anchor = String(arg('anchor'));
    if (arg('per-day')) opts.perDay = Number(arg('per-day'));
    if (arg('placements-per-day')) opts.placementsPerDay = Number(arg('placements-per-day'));
    const s = await seedAnalytics(prisma, opts);
    console.log(`Analytics seed: ${JSON.stringify(s)}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.includes('seed-analytics')) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
