/* Removes rows left in a DEV database by earlier e2e runs (before e2e got its own atol_e2e database).
 * Idempotent and conservative: only rows matching the exact markers the e2e specs use are touched.
 * Audit-log rows are append-only (trigger) and are never touched.
 *   pnpm db:clean-e2e-junk            dry run: lists what would be removed
 *   pnpm db:clean-e2e-junk -- --apply removes it (one transaction)
 */
import { PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided by the shell / CI */
}

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

interface Step {
  label: string;
  /** SELECT that lists the rows (first column = a readable label). */
  list: string;
  /** DELETE/UPDATE that removes them. */
  run: string;
}

// Markers (see apps/api/test/*.e2e-spec.ts): branch 'Test Branch' code BT<sfx>, region 'Test Region' RT<sfx>,
// zone 'Test Zone'/'Test Zone 2' ZT<sfx>, employees 'E2E Staff'/'E2E Staff 2' living in those branches.
const JUNK_BRANCH = `(SELECT id FROM branches WHERE name = 'Test Branch' AND code ~ '^BT[0-9A-Z]+$')`;
const JUNK_REGION = `(SELECT id FROM regions WHERE name = 'Test Region' AND code ~ '^RT[0-9A-Z]+$')`;
const JUNK_ZONE = `(SELECT id FROM zones WHERE name IN ('Test Zone', 'Test Zone 2') AND code ~ '^ZT[0-9A-Z]+$')`;
const JUNK_EMP = `(SELECT id FROM employees WHERE name IN ('E2E Staff', 'E2E Staff 2') AND home_branch_id IN ${JUNK_BRANCH})`;
const JUNK_BATCH = `(SELECT id FROM import_batches b WHERE b.file_id IN (SELECT id FROM file_objects WHERE file_name = 'data.csv'))`;

const STEPS: Step[] = [
  {
    label: 'delegations of e2e employees',
    list: `SELECT id::text FROM delegations WHERE employee_id IN ${JUNK_EMP} OR delegate_id IN ${JUNK_EMP}`,
    run: `DELETE FROM delegations WHERE employee_id IN ${JUNK_EMP} OR delegate_id IN ${JUNK_EMP}`,
  },
  {
    label: 'employee_branches of e2e employees',
    list: `SELECT employee_id::text FROM employee_branches WHERE employee_id IN ${JUNK_EMP}`,
    run: `DELETE FROM employee_branches WHERE employee_id IN ${JUNK_EMP}`,
  },
  {
    label: 'users of e2e employees',
    list: `SELECT coalesce(email, mobile) FROM users WHERE employee_id IN ${JUNK_EMP}`,
    run: `DELETE FROM users WHERE employee_id IN ${JUNK_EMP}`,
  },
  {
    label: 'e2e throwaway users (*@atol.test)',
    list: `SELECT email FROM users WHERE email LIKE 't-%@atol.test'`,
    run: `DELETE FROM users WHERE email LIKE 't-%@atol.test'`,
  },
  {
    label: "employees 'E2E Staff' / 'E2E Staff 2'",
    list: `SELECT name || ' ' || mobile FROM employees WHERE id IN ${JUNK_EMP}`,
    // reporting links between the junk rows are cleared first (they point at each other)
    run: `WITH u AS (UPDATE employees SET manager_id = NULL, backup_id = NULL, delegate_id = NULL
                     WHERE id IN ${JUNK_EMP} RETURNING 1)
          DELETE FROM employees WHERE id IN ${JUNK_EMP}`,
  },
  {
    label: "branches 'Test Branch'",
    list: `SELECT code FROM branches WHERE id IN ${JUNK_BRANCH}`,
    run: `DELETE FROM branches WHERE id IN ${JUNK_BRANCH}`, // working hours / coverage cascade
  },
  {
    label: "regions 'Test Region'",
    list: `SELECT code FROM regions WHERE id IN ${JUNK_REGION}`,
    run: `DELETE FROM regions WHERE id IN ${JUNK_REGION}`,
  },
  {
    label: "zones 'Test Zone' / 'Test Zone 2'",
    list: `SELECT code FROM zones WHERE id IN ${JUNK_ZONE}`,
    run: `DELETE FROM zones WHERE id IN ${JUNK_ZONE}`,
  },
  {
    label: "holidays 'E2E <sfx>'",
    list: `SELECT name FROM holidays WHERE name ~ '^E2E [0-9A-Z]+$'`,
    run: `DELETE FROM holidays WHERE name ~ '^E2E [0-9A-Z]+$'`,
  },
  {
    label: 'unused test roles (T_XXXXXX, not system)',
    list: `SELECT code FROM roles WHERE code ~ '^T_[A-Z0-9]{6}$' AND NOT is_system AND id NOT IN (SELECT role_id FROM user_roles)`,
    run: `DELETE FROM roles WHERE code ~ '^T_[A-Z0-9]{6}$' AND NOT is_system AND id NOT IN (SELECT role_id FROM user_roles)`,
  },
  {
    label: "devices 'e2e-*' (refresh tokens cascade)",
    list: `SELECT device_id FROM devices WHERE device_id LIKE 'e2e-%'`,
    run: `DELETE FROM devices WHERE device_id LIKE 'e2e-%'`,
  },
  {
    label: "import batches of the e2e uploads (file 'data.csv')",
    list: `SELECT type::text || ' ' || status::text FROM import_batches WHERE id IN ${JUNK_BATCH}`,
    run: `DELETE FROM import_batches WHERE id IN ${JUNK_BATCH}`,
  },
  {
    label: "stored files 'data.csv' no batch uses any more",
    list: `SELECT storage_key FROM file_objects WHERE file_name = 'data.csv' AND id NOT IN (SELECT file_id FROM import_batches) AND id NOT IN (SELECT error_file_id FROM import_batches WHERE error_file_id IS NOT NULL)`,
    run: `DELETE FROM file_objects WHERE file_name = 'data.csv' AND id NOT IN (SELECT file_id FROM import_batches) AND id NOT IN (SELECT error_file_id FROM import_batches WHERE error_file_id IS NOT NULL)`,
  },
  {
    label: "reason codes 'E2E_*'",
    list: `SELECT code FROM reason_codes WHERE code LIKE 'E2E\\_%' AND label = 'E2E reason'`,
    run: `DELETE FROM reason_codes WHERE code LIKE 'E2E\\_%' AND label = 'E2E reason'`,
  },
  {
    label: "clients 'E2E Client *'",
    list: `SELECT name FROM clients WHERE name LIKE 'E2E Client %'`,
    run: `DELETE FROM clients WHERE name LIKE 'E2E Client %'`,
  },
  {
    label: "locations 'Impur*' / 'Imgaon*'",
    list: `SELECT name FROM locations WHERE name ~ '^(Impur|Imgaon)[A-Z0-9]{5}$'`,
    run: `DELETE FROM locations WHERE name ~ '^(Impur|Imgaon)[A-Z0-9]{5}$'`,
  },
];

async function main(): Promise<void> {
  const db = new URL(process.env['DATABASE_URL'] ?? '').pathname.slice(1);
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on database "${db}"`);
  const summary: string[] = [];
  await prisma.$transaction(
    async (tx) => {
      for (const s of STEPS) {
        const rows = await tx.$queryRawUnsafe<Record<string, string>[]>(s.list);
        const names = rows.map((r) => Object.values(r)[0]);
        if (!rows.length) continue;
        summary.push(`${s.label}: ${rows.length}`);
        console.log(`- ${s.label}: ${rows.length}`);
        const shown = names.slice(0, 12).join(', ');
        console.log(`    ${shown}${names.length > 12 ? ', ...' : ''}`);
        if (apply) await tx.$executeRawUnsafe(s.run);
      }
    },
    { timeout: 60_000 },
  );
  console.log(
    summary.length ? (apply ? 'Done.' : 'Nothing changed (dry run).') : 'Nothing to remove.',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
