/* Removes the demo data that `SEED_DEMO=yes pnpm db:seed` and `pnpm db:seed-analytics` add (UAT demos). Reference
 * data (roles, permissions, org, masters, templates) and real records stay.
 *
 *   pnpm db:clean-demo            # dry run: prints what would be removed, changes nothing
 *   pnpm db:clean-demo --apply    # removes it, in one transaction
 *
 * Demo rows are found by their fixed seed markers (codes, numbers, e-mails, `demo` tags). Everything that depends on
 * them through a NOT NULL or cascading foreign key is removed with them (records a demo login created during a demo
 * included); an optional reference from a real record is cleared instead. audit_log is append-only and has no foreign
 * keys, so it is never touched.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { cleanupAnalytics } from './seed-analytics';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided */
}

const DEMO_VENDOR_CODES = [
  'SV-OWN-1',
  'SV-OWN-2',
  'SV-OWN-3',
  'SV-BRK-1',
  'SV-BRK-2',
  'SV-BRK-3',
  'SV-BO-1',
  'SV-BO-2',
  'DEMO-V1',
];
/** Demo staff created by the demo seed (employee and sign-in). */
const DEMO_STAFF = [
  'admin@atol.local',
  'md@atol.local',
  'bm.mumbai@atol.local',
  'exec.mumbai@atol.local',
];
/** Reference-seed employees that only got a demo sign-in: the sign-in goes, the employee stays. */
const DEMO_SIGNIN_ONLY = ['mkt.mumbai@atol.local'];
const OWN_FLEET_REGS = ['MH04AB1234', 'MH04CD5678', 'MH43EF9012', 'MH12GH3456'];
const OWN_FLEET_DRIVERS = ['919930200001', '919930200002', '919930200003', '919930200010'];

interface Fk {
  child: string;
  col: string;
  notNull: boolean;
  parent: string;
  pcol: string;
  action: string; // confdeltype: a no action, r restrict, c cascade, n set null, d set default
}

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  try {
    // analytics history (tagged ANL-) has its own cleanup; run first so the walk below only sees the seed's own rows
    if (apply) {
      await cleanupAnalytics(prisma);
      const left = await prisma.enquiry.count({ where: { number: { startsWith: 'ANL-' } } });
      if (left) throw new Error(`analytics cleanup left ${left} ANL- enquiries`);
    }
    const fks = await prisma.$queryRawUnsafe<Fk[]>(`
      SELECT c.conrelid::regclass::text AS child, a.attname AS col, a.attnotnull AS "notNull",
             c.confrelid::regclass::text AS parent, af.attname AS pcol, c.confdeltype::text AS action
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = c.confkey[1]
      WHERE c.contype = 'f' AND c.conparentid = 0 AND array_length(c.conkey, 1) = 1`);
    const multi = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM pg_constraint WHERE contype = 'f' AND array_length(conkey, 1) > 1`,
    );
    if (Number(multi[0]?.n ?? 0) > 0)
      console.warn('note: multi-column foreign keys are not followed');

    const pkCache = new Map<string, string[]>();
    const pkOf = async (table: string): Promise<string[]> => {
      const hit = pkCache.get(table);
      if (hit) return hit;
      const rows = await prisma.$queryRawUnsafe<{ col: string }[]>(
        `SELECT a.attname AS col FROM pg_index i
         JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
         WHERE i.indrelid = $1::regclass AND i.indisprimary ORDER BY a.attnum`,
        table,
      );
      if (!rows.length)
        throw new Error(`table ${table} has no primary key; cannot remove its rows safely`);
      pkCache.set(
        table,
        rows.map((r) => r.col),
      );
      return pkCache.get(table) as string[];
    };
    const referenced = (table: string) => [
      ...new Set(fks.filter((f) => f.parent === table).map((f) => f.pcol)),
    ];

    // rows to delete, per table: pk key -> row (pk columns + referenced columns, as text)
    const del = new Map<string, Map<string, Record<string, string | null>>>();
    const queue: { table: string; rows: Record<string, string | null>[] }[] = [];
    const add = async (table: string, where: string, params: unknown[]) => {
      const pk = await pkOf(table);
      const cols = [...new Set([...pk, ...referenced(table)])];
      const rows = await prisma.$queryRawUnsafe<Record<string, string | null>[]>(
        `SELECT ${cols.map((c) => `${q(c)}::text AS ${q(c)}`).join(', ')} FROM ${table} WHERE ${where}`,
        ...params,
      );
      const set = del.get(table) ?? new Map();
      del.set(table, set);
      const fresh = rows.filter((r) => {
        const k = pk.map((c) => r[c]).join('|');
        if (set.has(k)) return false;
        set.set(k, r);
        return true;
      });
      if (fresh.length) queue.push({ table, rows: fresh });
    };

    // ---- roots: the demo seed's fixed markers
    const ids = async (sql: string, ...p: unknown[]) =>
      (await prisma.$queryRawUnsafe<{ id: string }[]>(sql, ...p)).map((r) => r.id);
    const demoVendors = (
      await prisma.vendor.findMany({
        where: { code: { in: DEMO_VENDOR_CODES } },
        select: { id: true },
      })
    ).map((v) => v.id);
    const contacts = (
      await prisma.vendorContact.findMany({
        where: { vendorId: { in: demoVendors } },
        select: { id: true },
      })
    ).map((c) => c.id);
    const staff = (
      await prisma.employee.findMany({ where: { email: { in: DEMO_STAFF } }, select: { id: true } })
    ).map((e) => e.id);
    const users = (
      await prisma.user.findMany({
        where: {
          OR: [
            { email: { in: [...DEMO_STAFF, ...DEMO_SIGNIN_ONLY] } },
            { employeeId: { in: staff } },
            { vendorContactId: { in: contacts } },
          ],
        },
        select: { id: true },
      })
    ).map((u) => u.id);
    const vehicles = (
      await prisma.vehicle.findMany({
        where: { OR: [{ regNo: { in: OWN_FLEET_REGS } }, { ownerVendorId: { in: demoVendors } }] },
        select: { id: true },
      })
    ).map((v) => v.id);
    const drivers = (
      await prisma.driver.findMany({
        where: { OR: [{ mobile: { in: OWN_FLEET_DRIVERS } }, { vendorId: { in: demoVendors } }] },
        select: { id: true },
      })
    ).map((d) => d.id);
    const enquiries = (
      await prisma.enquiry.findMany({
        where: { number: { startsWith: 'ENQ-DEMO-' } },
        select: { id: true },
      })
    ).map((e) => e.id);
    const placements = (
      await prisma.placement.findMany({
        where: { number: { startsWith: 'PLC-DEMO-' } },
        select: { id: true },
      })
    ).map((p) => p.id);
    const tasks = await ids(`SELECT id::text AS id FROM tasks WHERE policy ? 'demo'`);
    const blacklist = (
      await prisma.blacklistEntry.findMany({
        where: { remarks: { startsWith: 'Demo request:' } },
        select: { id: true },
      })
    ).map((b) => b.id);
    const approvals = (
      await prisma.approvalRequest.findMany({
        where: { entityType: 'BlacklistEntry', entityId: { in: blacklist } },
        select: { id: true },
      })
    ).map((a) => a.id);
    const notifications = (
      await prisma.notification.findMany({
        where: { entityType: 'DemoSeed' },
        select: { id: true },
      })
    ).map((n) => n.id);
    const conversations = (
      await prisma.waConversation.findMany({
        where: { phoneNumberId: 'demo-phone-number-id' },
        select: { id: true },
      })
    ).map((c) => c.id);
    const emailAccounts = (
      await prisma.emailAccount.findMany({
        where: { address: 'sales@atol.local' },
        select: { id: true },
      })
    ).map((a) => a.id);
    const aiRequests = (
      await prisma.aiRequest.findMany({ where: { model: 'demo' }, select: { id: true } })
    ).map((a) => a.id);

    const byId = async (model: Prisma.ModelName, list: string[]) => {
      if (!list.length) return;
      const table = Prisma.dmmf.datamodel.models.find((m) => m.name === model)?.dbName ?? model;
      await add(table, `id = ANY($1::uuid[])`, [list]);
    };
    await byId('Vendor', demoVendors);
    await byId('User', users);
    await byId('Employee', staff);
    await byId('Vehicle', vehicles);
    await byId('Driver', drivers);
    await byId('Enquiry', enquiries);
    await byId('Placement', placements);
    await byId('Task', tasks);
    await byId('BlacklistEntry', blacklist);
    await byId('ApprovalRequest', approvals);
    await byId('Notification', notifications);
    await byId('WaConversation', conversations);
    await byId('EmailAccount', emailAccounts);
    await byId('AiRequest', aiRequests);

    // ---- follow foreign keys: NOT NULL or cascading children go too; optional references are cleared later
    while (queue.length) {
      const { table, rows } = queue.shift() as (typeof queue)[number];
      for (const fk of fks.filter((f) => f.parent === table)) {
        if (fk.action === 'n' || fk.action === 'd') continue; // the database clears these itself
        if (!fk.notNull && fk.action !== 'c') continue;
        const values = [
          ...new Set(rows.map((r) => r[fk.pcol]).filter((v): v is string => v !== null)),
        ];
        if (!values.length) continue;
        await add(fk.child, `${q(fk.col)}::text = ANY($1::text[])`, [values]);
      }
    }

    // optional references from rows that stay
    const nulls: { fk: Fk; values: string[] }[] = [];
    for (const [table, set] of del) {
      for (const fk of fks.filter(
        (f) => f.parent === table && !f.notNull && f.action !== 'c' && f.action !== 'n',
      )) {
        const values = [
          ...new Set(
            [...set.values()].map((r) => r[fk.pcol]).filter((v): v is string => v !== null),
          ),
        ];
        if (values.length) nulls.push({ fk, values });
      }
    }

    const report = [...del].map(([t, s]) => ({ table: t, rows: s.size })).filter((r) => r.rows);
    report.sort((a, b) => b.rows - a.rows);
    console.log(apply ? 'Removing demo data:' : 'Dry run (nothing changed). Would remove:');
    console.table(report);

    if (!apply) {
      const anl = await prisma.enquiry.count({ where: { number: { startsWith: 'ANL-' } } });
      console.log(
        `Analytics history: ${anl} ANL- enquiries and their placements, quotes and messages`,
      );
      console.log('Run again with --apply to remove it.');
      return;
    }

    await prisma.$transaction(
      async (tx) => {
        for (const { fk, values } of nulls) {
          const pk = await pkOf(fk.child);
          const keep = del.get(fk.child);
          const skip = keep ? [...keep.keys()] : [];
          await tx.$executeRawUnsafe(
            `UPDATE ${fk.child} SET ${q(fk.col)} = NULL WHERE ${q(fk.col)}::text = ANY($1::text[])
               AND NOT ((${pk.map(q).join(` || '|' || `)})::text = ANY($2::text[]))`,
            values,
            skip,
          );
        }
        // delete children before parents: retry tables a foreign key still blocks
        let pending = [...del.entries()].filter(([, s]) => s.size);
        for (let pass = 0; pending.length && pass < 30; pass++) {
          const next: typeof pending = [];
          for (const [table, set] of pending) {
            const pk = await pkOf(table);
            await tx.$executeRawUnsafe('SAVEPOINT demo_del');
            try {
              await tx.$executeRawUnsafe(
                `DELETE FROM ${table} WHERE (${pk.map((c) => `${q(c)}::text`).join(` || '|' || `)}) = ANY($1::text[])`,
                [...set.keys()],
              );
              await tx.$executeRawUnsafe('RELEASE SAVEPOINT demo_del');
            } catch {
              await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT demo_del');
              next.push([table, set]);
            }
          }
          if (next.length === pending.length) {
            throw new Error(`could not remove rows from: ${next.map(([t]) => t).join(', ')}`);
          }
          pending = next;
        }
        // the AI usage week the demo seed wrote (exact seeded figures only)
        await tx.$executeRawUnsafe(
          `DELETE FROM ai_usage_dailies WHERE provider = 'gemini' AND (
             (feature = 'email.triage' AND calls = 12 AND cost_paise = 40) OR
             (feature = 'email.draft' AND calls = 4 AND cost_paise = 60) OR
             (feature = 'text.translate' AND calls = 3 AND cost_paise = 15))`,
        );
      },
      { timeout: 300_000, maxWait: 30_000 },
    );
    console.log('Demo data removed.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
