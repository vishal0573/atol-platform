/* Production-sized data for the load test (ATOL-639, infra/k6/README.md). LOCAL / STAGING PERFORMANCE DATABASES ONLY:
 * point DATABASE_URL at a separate database (e.g. atol_load), never at the dev `atol` database and never at production.
 *
 *   pnpm db:seed-load                  # bulk volumes (idempotent: fixed ids, ON CONFLICT DO NOTHING, tagged LD-/LDV-/LDE-)
 *   pnpm db:seed-load -- --prepare     # per run: refresh open requirements + partner OTP challenges, writes a JSON for k6
 *   pnpm db:seed-load -- --clean       # removes everything this script created
 *
 * Volumes follow docs/architecture/12-nfr-scalability-observability.md section 2 (go-live column): 4,000 vendors,
 * 300 staff, ~30 recipients per placement, and 5 to 6 months of message / webhook / audit run-rate (full year-1 volume is
 * about 2.5x the defaults: raise them with the flags below if the disk allows).
 */
import { writeFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided */
}

export interface LoadSeedOptions {
  vendors: number;
  staff: number;
  messages: number;
  waMessages: number;
  webhookEvents: number;
  auditRows: number;
  notificationsPerUser: number;
  /** Days over which the volume tables are spread (ending now). */
  days: number;
}

export const DEFAULT_LOAD_SEED: LoadSeedOptions = {
  vendors: 4000,
  staff: 300,
  messages: 1_500_000,
  waMessages: 1_500_000,
  webhookEvents: 1_500_000,
  auditRows: 2_000_000,
  notificationsPerUser: 40,
  days: 160,
};

const log = (s: string) =>
  console.log(`[seed-load ${new Date().toISOString().slice(11, 19)}] ${s}`);

async function guard(prisma: PrismaClient): Promise<void> {
  const [row] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (
    !row ||
    row.db === 'atol' ||
    row.db === 'atol_e2e' ||
    !/load|perf|stg|staging/i.test(row.db)
  ) {
    throw new Error(
      `Refusing to run against database "${row?.db}": use a dedicated performance database (name contains load, perf or staging).`,
    );
  }
}

export async function seedLoad(
  prisma: PrismaClient,
  overrides: Partial<LoadSeedOptions> = {},
): Promise<void> {
  const o = { ...DEFAULT_LOAD_SEED, ...overrides };
  // md5-derived ids with valid UUID version/variant bits (the API validates path ids with IsUUID)
  await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION ld_uuid(t text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
    $$ SELECT overlay(overlay(md5(t) placing '4' from 13) placing '8' from 17)::uuid $$`);
  const x = async (label: string, sql: Prisma.Sql) => {
    const t = Date.now();
    const n = await prisma.$executeRaw(sql);
    log(`${label}: ${n} rows in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  };

  // ---- vendors, contacts, partner users, routes -------------------------------------------------------------
  await x(
    'vendors',
    Prisma.sql`
    INSERT INTO vendors (id, type, firm, code, base_location_id, onboarding_branch_id, status, app_status, language, score,
                         last_activity_at, created_at, updated_at, is_active)
    SELECT ld_uuid('ldv-' || i)::uuid,
           (ARRAY['OWNER','BROKER','BROKER_OWNER'])[1 + i % 3]::"VendorType",
           'Load Vendor ' || i, 'LDV-' || i,
           (SELECT (array_agg(id))[1 + i % count(*)::int] FROM locations),
           (SELECT (array_agg(id))[1 + i % count(*)::int] FROM branches),
           'ACTIVE', 'ACTIVE', (CASE WHEN i % 2 = 0 THEN 'HI' ELSE 'EN' END)::"Language", 40 + i % 60,
           now() - make_interval(hours => (i % 500)::int), now() - make_interval(days => (i % 300)::int), now(), TRUE
    FROM generate_series(1, ${o.vendors}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'vendor contacts',
    Prisma.sql`
    INSERT INTO vendor_contacts (id, vendor_id, name, mobile, whatsapp, is_primary, is_active, wa_opt_in_at, created_at, updated_at)
    SELECT ld_uuid('ldc-' || i)::uuid, ld_uuid('ldv-' || i)::uuid, 'Load Contact ' || i, '917' || lpad(i::text, 9, '0'),
           '917' || lpad(i::text, 9, '0'), TRUE, TRUE, now() - interval '30 days', now(), now()
    FROM generate_series(1, ${o.vendors}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'vendor users',
    Prisma.sql`
    INSERT INTO users (id, type, vendor_contact_id, mobile, status, language, two_factor_enabled, must_change_password, created_at, updated_at)
    SELECT ld_uuid('ldu-' || i)::uuid, 'VENDOR', ld_uuid('ldc-' || i)::uuid, '917' || lpad(i::text, 9, '0'), 'ACTIVE',
           (CASE WHEN i % 2 = 0 THEN 'HI' ELSE 'EN' END)::"Language", FALSE, FALSE, now(), now()
    FROM generate_series(1, ${o.vendors}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'vendor user roles',
    Prisma.sql`
    INSERT INTO user_roles (id, user_id, role_id, created_at, updated_at)
    SELECT ld_uuid('ldur-' || i)::uuid, ld_uuid('ldu-' || i)::uuid, (SELECT id FROM roles WHERE code = 'VENDOR'), now(), now()
    FROM generate_series(1, ${o.vendors}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  // three routes each, three vehicle types each: about 1,000 candidate vendors per route (matching caps at 50)
  await x(
    'vendor routes',
    Prisma.sql`
    INSERT INTO vendor_routes (id, vendor_id, route_id, vehicle_type_ids, is_preferred, is_active, created_at, updated_at)
    SELECT ld_uuid('ldvr-' || i || '-' || k)::uuid, ld_uuid('ldv-' || i)::uuid,
           (SELECT (array_agg(id ORDER BY id))[1 + (i + k * 4) % count(*)::int] FROM routes WHERE is_active),
           (SELECT array_agg(id) FROM (SELECT id FROM vehicle_types WHERE is_active ORDER BY id OFFSET (i + k) % 7 LIMIT 3) t),
           (i % 10 = 0), TRUE, now(), now()
    FROM generate_series(1, ${o.vendors}) AS i CROSS JOIN generate_series(0, 2) AS k
    ON CONFLICT (id) DO NOTHING`,
  );

  // ---- staff: clones of the three demo staff templates (same demo password) ---------------------------------
  const tpl = async (email: string) =>
    (
      await prisma.$queryRaw<{ eid: string; uid: string; rid: string }[]>`
      SELECT e.id AS eid, u.id AS uid, ur.role_id AS rid FROM users u JOIN employees e ON e.id = u.employee_id
      JOIN user_roles ur ON ur.user_id = u.id WHERE u.email = ${email}`
    )[0];
  const templates = [
    { t: await tpl('exec.mumbai@atol.local'), share: 0.7 },
    { t: await tpl('mkt.mumbai@atol.local'), share: 0.2 },
    { t: await tpl('bm.mumbai@atol.local'), share: 0.1 },
  ];
  let offset = 0;
  for (const [ti, { t, share }] of templates.entries()) {
    if (!t) throw new Error('run `pnpm db:seed` first (demo staff templates are missing)');
    const n = Math.round(o.staff * share);
    const lo = offset + 1;
    const hi = offset + n;
    offset = hi;
    await x(
      `staff employees (template ${ti})`,
      Prisma.sql`
      INSERT INTO employees (id, code, name, mobile, email, vertical_id, designation_id, scope_type, scope_id, home_branch_id,
                             manager_id, language, status, created_at, updated_at, is_active)
      SELECT ld_uuid('lde-' || i)::uuid, 'LDE-' || i, 'Load Staff ' || i, '9180' || lpad(i::text, 8, '0'),
             'ld.staff' || i || '@atol.local', e.vertical_id, e.designation_id, 'BRANCH', b.id, b.id, e.manager_id, 'EN', 'ACTIVE',
             now(), now(), TRUE
      FROM generate_series(${lo}, ${hi}) AS i
      CROSS JOIN (SELECT * FROM employees WHERE id = ${t.eid}::uuid) e
      CROSS JOIN LATERAL (SELECT id FROM branches ORDER BY id OFFSET (i % (SELECT count(*) FROM branches))::int LIMIT 1) b
      ON CONFLICT (id) DO NOTHING`,
    );
    await x(
      `staff users (template ${ti})`,
      Prisma.sql`
      INSERT INTO users (id, type, employee_id, mobile, email, password_hash, status, language, two_factor_enabled,
                         must_change_password, created_at, updated_at)
      SELECT ld_uuid('ldsu-' || i)::uuid, 'STAFF', ld_uuid('lde-' || i)::uuid, '9180' || lpad(i::text, 8, '0'),
             'ld.staff' || i || '@atol.local', u.password_hash, 'ACTIVE', 'EN', FALSE, FALSE, now(), now()
      FROM generate_series(${lo}, ${hi}) AS i CROSS JOIN (SELECT password_hash FROM users WHERE id = ${t.uid}::uuid) u
      ON CONFLICT (id) DO NOTHING`,
    );
    await x(
      `staff roles (template ${ti})`,
      Prisma.sql`
      INSERT INTO user_roles (id, user_id, role_id, created_at, updated_at)
      SELECT ld_uuid('ldsur-' || i)::uuid, ld_uuid('ldsu-' || i)::uuid, ${t.rid}::uuid, now(), now()
      FROM generate_series(${lo}, ${hi}) AS i
      ON CONFLICT (id) DO NOTHING`,
    );
  }

  // ---- recipients: about 30 vendors per historical placement (NFR: 30 matched, cap 50) -----------------------
  await x(
    'requirement recipients',
    Prisma.sql`
    INSERT INTO requirement_recipients (id, placement_id, kind, vendor_id, channel, rank, contact_status, delivery_status,
                                        sent_at, delivered_at, created_at, updated_at)
    SELECT ld_uuid('ldrr-' || p.id::text || ':' || k)::uuid, p.id, 'VENDOR', ld_uuid('ldv-' || (1 + (abs(hashtextextended(p.id::text, 7)) + k * 131) % ${o.vendors}))::uuid,
           'WHATSAPP', k, 'SENT', 'DELIVERED', p.created_at + interval '5 seconds', p.created_at + interval '9 seconds', p.created_at, p.created_at
    FROM placements p CROSS JOIN generate_series(1, 30) AS k
    WHERE p.number LIKE 'ANL-%'
    ON CONFLICT DO NOTHING`,
  );

  // ---- run-rate volumes -------------------------------------------------------------------------------------
  const spread = (n: number, i = 'i') =>
    Prisma.raw(`now() - make_interval(secs => (${i}::float8 / ${n}) * ${o.days} * 86400)`);
  await x(
    'messages',
    Prisma.sql`
    INSERT INTO messages (id, channel, recipient_vendor_contact_id, recipient_address, language, entity_type, entity_id, payload,
                          idempotency_key, status, billable, cost_category, cost_paise, queued_at, sent_at, delivered_at,
                          created_at, updated_at, branch_id)
    SELECT ld_uuid('ldm-' || i)::uuid, 'WHATSAPP', ld_uuid('ldc-' || (1 + i % ${o.vendors}))::uuid, '917' || lpad((1 + i % ${o.vendors})::text, 9, '0'), 'EN',
           'Placement', NULL, jsonb_build_object('template', 'requirement_new', 'n', i), 'ldm-' || i, 'DELIVERED', TRUE, 'utility', 12,
           ${spread(o.messages)}, ${spread(o.messages)}, ${spread(o.messages)}, ${spread(o.messages)}, ${spread(o.messages)},
           (SELECT (array_agg(id))[1 + i % count(*)::int] FROM branches)
    FROM generate_series(1, ${o.messages}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'wa conversations',
    Prisma.sql`
    INSERT INTO wa_conversations (id, phone_number_id, contact_phone, vendor_id, vendor_contact_id, branch_id, status,
                                  last_message_at, created_at, updated_at)
    SELECT ld_uuid('ldwc-' || i)::uuid, '100000000001', '917' || lpad(i::text, 9, '0'), ld_uuid('ldv-' || i)::uuid, ld_uuid('ldc-' || i)::uuid,
           (SELECT (array_agg(id))[1 + i % count(*)::int] FROM branches), 'REPLIED', now() - make_interval(hours => (i % 400)::int), now(), now()
    FROM generate_series(1, ${o.vendors}) AS i
    ON CONFLICT DO NOTHING`,
  );
  await x(
    'wa messages',
    Prisma.sql`
    INSERT INTO wa_messages (id, conversation_id, direction, type, body, provider_msg_id, status, "timestamp", created_at, updated_at)
    SELECT ld_uuid('ldwm-' || i)::uuid, ld_uuid('ldwc-' || (1 + i % ${o.vendors}))::uuid, (CASE WHEN i % 3 = 0 THEN 'IN' ELSE 'OUT' END)::"Direction",
           'TEXT', 'load test message ' || i, 'wamid.ld' || i, 'DELIVERED', ${spread(o.waMessages)}, ${spread(o.waMessages)}, ${spread(o.waMessages)}
    FROM generate_series(1, ${o.waMessages}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'webhook events',
    Prisma.sql`
    INSERT INTO webhook_events (id, provider, event_id, signature_valid, payload, status, received_at, processed_at, created_at, updated_at)
    SELECT ld_uuid('ldw-' || i)::uuid, 'whatsapp', 'ldw-' || i, TRUE,
           jsonb_build_object('entry', jsonb_build_array(jsonb_build_object('id', 'waba', 'changes', jsonb_build_array(jsonb_build_object(
             'field', 'messages', 'value', jsonb_build_object('statuses', jsonb_build_array(jsonb_build_object('id', 'wamid.ld' || i, 'status', 'delivered', 'recipient_id', '917' || lpad((1 + i % ${o.vendors})::text, 9, '0')))))))) ),
           'PROCESSED', ${spread(o.webhookEvents)}, ${spread(o.webhookEvents)}, ${spread(o.webhookEvents)}, ${spread(o.webhookEvents)}
    FROM generate_series(1, ${o.webhookEvents}) AS i
    ON CONFLICT (id) DO NOTHING`,
  );
  await x(
    'audit log',
    Prisma.sql`
    INSERT INTO audit_log (id, at, actor_id, actor_role, action, entity, entity_id, branch_id, before, after, ip, request_id)
    SELECT ld_uuid('lda-' || i)::uuid, ${spread(o.auditRows)}, ld_uuid('ldsu-' || (1 + i % ${o.staff}))::uuid, 'OPS_EXEC',
           (ARRAY['CREATE','UPDATE','UPDATE','UPDATE','READ_CONFIDENTIAL','LOGIN'])[1 + i % 6]::"AuditAction",
           (ARRAY['Placement','Quote','Enquiry','Vendor','Task'])[1 + i % 5], ld_uuid('lda-e-' || (i % 50000))::uuid,
           (SELECT (array_agg(id))[1 + i % count(*)::int] FROM branches),
           jsonb_build_object('status', 'POSTED'), jsonb_build_object('status', 'QUOTED', 'version', i % 9, 'note', 'load test row'),
           '10.0.' || (i % 250) || '.' || (i % 200), ld_uuid('ldreq-' || i)
    FROM generate_series(1, ${o.auditRows}) AS i
    ON CONFLICT DO NOTHING`,
  );
  await x(
    'notifications',
    Prisma.sql`
    INSERT INTO notifications (id, user_id, type, title_key, params, severity, entity_type, requires_ack, read_at, created_at, updated_at)
    SELECT ld_uuid('ldn-' || u.i || ':' || k)::uuid, u.id, (ARRAY['requirement.new','quote.received','task.assigned','task.overdue'])[1 + k % 4],
           'notify.generic', jsonb_build_object('n', k), (ARRAY['INFO','INFO','WARN','CRITICAL'])[1 + k % 4]::"Severity", 'Placement', FALSE,
           CASE WHEN k > 5 THEN now() - make_interval(hours => k::int) END, now() - make_interval(hours => (k * 3)::int), now()
    FROM (SELECT id, row_number() OVER (ORDER BY id) AS i FROM users WHERE type = 'STAFF' OR mobile LIKE '917%') u
    CROSS JOIN generate_series(1, ${o.notificationsPerUser}) AS k
    ON CONFLICT (id) DO NOTHING`,
  );

  log('ANALYZE ...');
  await prisma.$executeRawUnsafe('ANALYZE');
  log('done');
}

export async function cleanupLoad(prisma: PrismaClient): Promise<void> {
  const q = (s: Prisma.Sql) => prisma.$executeRaw(s);
  await q(
    Prisma.sql`DELETE FROM requirement_recipients WHERE placement_id IN (SELECT id FROM placements WHERE number LIKE 'LDO-%')`,
  );
  await q(
    Prisma.sql`DELETE FROM requirement_recipients WHERE id IN (SELECT ld_uuid('ldrr-' || p.id::text || ':' || k)::uuid FROM placements p CROSS JOIN generate_series(1,30) k WHERE p.number LIKE 'ANL-%')`,
  );
  await q(Prisma.sql`DELETE FROM placements WHERE number LIKE 'LDO-%'`);
  await q(
    Prisma.sql`DELETE FROM notifications WHERE id IN (SELECT id FROM notifications WHERE title_key = 'notify.generic')`,
  );
  await q(
    Prisma.sql`DELETE FROM audit_log WHERE actor_role = 'OPS_EXEC' AND after->>'note' = 'load test row'`,
  );
  await q(Prisma.sql`DELETE FROM webhook_events WHERE event_id LIKE 'ldw-%'`);
  await q(Prisma.sql`DELETE FROM wa_messages WHERE provider_msg_id LIKE 'wamid.ld%'`);
  await q(
    Prisma.sql`DELETE FROM wa_conversations WHERE phone_number_id = '100000000001' AND contact_phone LIKE '917%'`,
  );
  await q(Prisma.sql`DELETE FROM messages WHERE idempotency_key LIKE 'ldm-%'`);
  await q(Prisma.sql`DELETE FROM otp_challenges WHERE mobile LIKE '917%'`);
  await q(
    Prisma.sql`DELETE FROM user_roles WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'ld.staff%' OR mobile LIKE '917%' AND type = 'VENDOR' AND vendor_contact_id IN (SELECT id FROM vendor_contacts WHERE name LIKE 'Load Contact%'))`,
  );
  await q(
    Prisma.sql`DELETE FROM users WHERE email LIKE 'ld.staff%' OR vendor_contact_id IN (SELECT id FROM vendor_contacts WHERE name LIKE 'Load Contact%')`,
  );
  await q(Prisma.sql`DELETE FROM employees WHERE code LIKE 'LDE-%'`);
  await q(
    Prisma.sql`DELETE FROM vendor_routes WHERE vendor_id IN (SELECT id FROM vendors WHERE code LIKE 'LDV-%')`,
  );
  await q(Prisma.sql`DELETE FROM vendor_contacts WHERE name LIKE 'Load Contact%'`);
  await q(Prisma.sql`DELETE FROM vendors WHERE code LIKE 'LDV-%'`);
}

/**
 * Per-run preparation (idempotent):
 *  - "open requirements": OPEN placements (POSTED, quote deadline +12 h) cloned from a seeded placement, each sent to ~40 of the
 *    first 1,000 vendors (every one of them gets 3 open requirements to quote on);
 *  - partner login challenges: one OTP challenge per partner with a code known to this script (HMAC with TOKEN_HMAC_KEY,
 *    exactly as the API stores it), so the load test can verify real OTP logins without any bypass in the API.
 * Writes the k6 data file (ids and mobiles) to --out.
 */
export async function prepareLoad(
  prisma: PrismaClient,
  opts: { open: number; partners: number; out: string },
): Promise<void> {
  const [fn] = await prisma.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'ld_uuid'`;
  if (!fn?.n) throw new Error('run `pnpm db:seed-load` before --prepare');
  const key = process.env['TOKEN_HMAC_KEY'];
  if (!key) throw new Error('TOKEN_HMAC_KEY must be set (same value as the API under test)');

  const [src] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM placements WHERE number LIKE 'ANL-%' AND status = 'POSTED' LIMIT 1`;
  const template =
    src?.id ??
    (
      await prisma.$queryRaw<
        { id: string }[]
      >`SELECT id FROM placements WHERE number LIKE 'ANL-%' LIMIT 1`
    )[0]?.id;
  if (!template) throw new Error('no template placement: run `pnpm db:seed-analytics` first');

  await prisma.$executeRaw`
    INSERT INTO placements
    SELECT (jsonb_populate_record(null::placements, to_jsonb(p) || jsonb_build_object(
        'id', ld_uuid('ldo-' || i)::uuid, 'number', 'LDO-' || lpad(i::text, 5, '0'), 'status', 'POSTED', 'version', 1,
        'client_request_id', NULL, 'created_at', now(), 'updated_at', now()))).*
    FROM placements p CROSS JOIN generate_series(1, ${opts.open}) AS i
    WHERE p.id = ${template}::uuid
    ON CONFLICT (id) DO NOTHING`;
  await prisma.$executeRaw`
    UPDATE placements SET posted_at = now(), quote_deadline_at = now() + interval '12 hours', deadline_at = now() + interval '24 hours',
           status = 'POSTED', updated_at = now()
    WHERE number LIKE 'LDO-%'`;
  await prisma.$executeRaw`DELETE FROM quotes WHERE placement_id IN (SELECT id FROM placements WHERE number LIKE 'LDO-%')`;
  await prisma.$executeRaw`
    INSERT INTO requirement_recipients (id, placement_id, kind, vendor_id, channel, rank, contact_status, delivery_status,
                                        sent_at, delivered_at, created_at, updated_at)
    SELECT ld_uuid('ldor-' || p.n || ':' || v.i)::uuid, p.id, 'VENDOR', ld_uuid('ldv-' || v.i)::uuid, 'WHATSAPP', 1, 'SENT', 'DELIVERED', now(), now(), now(), now()
    FROM (SELECT id, row_number() OVER (ORDER BY number) AS n FROM placements WHERE number LIKE 'LDO-%') p
    JOIN generate_series(1, ${opts.partners}) AS v(i) ON (v.i + p.n) % 3 = 0 OR (v.i * 7 + p.n) % 40 = 0
    ON CONFLICT DO NOTHING`;

  // OTP challenges (code 000000, valid 6 h)
  await prisma.$executeRaw`DELETE FROM otp_challenges WHERE mobile LIKE '917%' AND purpose = 'LOGIN'`;
  const rows = await prisma.$queryRaw<{ id: string; mobile: string; vendor_id: string }[]>`
    SELECT u.id, u.mobile, vc.vendor_id FROM users u JOIN vendor_contacts vc ON vc.id = u.vendor_contact_id
    WHERE vc.name LIKE 'Load Contact%' AND vc.mobile <= '917' || lpad(${opts.partners}::text, 9, '0') ORDER BY u.mobile`;
  const challenges = rows.map((r) => {
    const challengeId = crypto.randomUUID();
    const codeHash = createHmac('sha256', key).update(`${challengeId}:000000`).digest('hex');
    return { challengeId, codeHash, ...r };
  });
  for (let i = 0; i < challenges.length; i += 500) {
    const chunk = challenges.slice(i, i + 500);
    await prisma.$executeRaw`
      INSERT INTO otp_challenges (id, user_id, mobile, purpose, channel, code_hash, expires_at, max_attempts, created_at, updated_at)
      SELECT *, now() FROM unnest(${chunk.map((c) => c.challengeId)}::uuid[], ${chunk.map((c) => c.id)}::uuid[], ${chunk.map((c) => c.mobile)}::text[],
        ${chunk.map(() => 'LOGIN')}::"OtpPurpose"[], ${chunk.map(() => 'SMS')}::"Channel"[], ${chunk.map((c) => c.codeHash)}::text[],
        ${chunk.map(() => new Date(Date.now() + 6 * 3600_000))}::timestamptz[], ${chunk.map(() => 5)}::int[], ${chunk.map(() => new Date())}::timestamptz[])`;
  }

  const open = await prisma.$queryRaw<{ id: string; number: string }[]>`
    SELECT id, number FROM placements WHERE number LIKE 'LDO-%' ORDER BY number`;
  const ref = (
    await prisma.$queryRaw<
      { client_id: string; route_id: string; vehicle_type_id: string }[]
    >`SELECT client_id, route_id, vehicle_type_id FROM placements WHERE id = ${template}::uuid`
  )[0];
  const staff = await prisma.$queryRaw<{ email: string }[]>`
    SELECT email FROM users WHERE email LIKE 'ld.staff%' ORDER BY email`;
  const routes = await prisma.$queryRaw<
    { client_id: string; route_id: string; vehicle_type_id: string; n: number }[]
  >`
    SELECT client_id, route_id, vehicle_type_id, count(*)::int AS n FROM placements WHERE number LIKE 'ANL-%'
    GROUP BY 1,2,3 ORDER BY n DESC LIMIT 12`;
  writeFileSync(
    opts.out,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      openPlacements: open,
      partners: challenges.map((c) => ({
        mobile: c.mobile.slice(-10),
        challengeId: c.challengeId,
        vendorId: c.vendor_id,
      })),
      staffEmails: staff.map((s) => s.email),
      refPlacement: ref,
      postCombos: routes,
    }),
  );
  log(
    `prepared ${open.length} open placements, ${challenges.length} partner challenges -> ${opts.out}`,
  );
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await guard(prisma);
    if (process.argv.includes('--clean')) {
      await cleanupLoad(prisma);
      log('removed');
      return;
    }
    if (process.argv.includes('--prepare')) {
      await prepareLoad(prisma, {
        open: Number(arg('open') ?? 100),
        partners: Number(arg('partners') ?? 1000),
        out: arg('out') ?? 'load-data.json',
      });
      return;
    }
    const o: Partial<LoadSeedOptions> = {};
    for (const k of Object.keys(DEFAULT_LOAD_SEED) as (keyof LoadSeedOptions)[]) {
      const kebab = k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      if (arg(kebab)) o[k] = Number(arg(kebab));
    }
    await seedLoad(prisma, o);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.includes('seed-load')) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
