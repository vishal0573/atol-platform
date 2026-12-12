/* Creates the first administrator login on a new server (production skips the demo users of seed.ts).
 * Run once, after `prisma migrate deploy` and `pnpm db:seed`, from apps/api:
 *
 *   ADMIN_NAME="..." ADMIN_EMAIL="..." ADMIN_MOBILE="91XXXXXXXXXX" pnpm db:create-admin
 *
 * The script then asks for the password twice (shown as *, never in shell history). Without a terminal (CI,
 * scripts) it reads ADMIN_PASSWORD from the environment instead.
 *
 * Refuses to run when any administrator login already exists: later administrators are added in the app, where the
 * change goes through the MD / Director approval (D-97). Writes one audit row. */
import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided by the shell */
}

/** Same hash settings as PasswordService (doc 06 section 2). */
const ARGON = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} satisfies argon2.HashOptions;

/** Same rule as the reset / change password forms: 10 to 128 characters with a lower case, an upper case and a digit. */
export function passwordProblem(p: string): string | null {
  if (p.length < 10 || p.length > 128) return 'ADMIN_PASSWORD must be 10 to 128 characters';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/[0-9]/.test(p))
    return 'ADMIN_PASSWORD needs a lower case letter, an upper case letter and a digit';
  return null;
}

/** Reads a line from the terminal showing * for each character. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = '';
    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    const done = (fn: () => void) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener('data', onData);
      process.stdout.write('\n');
      fn();
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return done(() => resolve(value));
        if (ch === '\u0003') return done(() => reject(new Error('cancelled')));
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (ch >= ' ') {
          value += ch;
          process.stdout.write('*');
        }
      }
    };
    input.on('data', onData);
  });
}

async function readPassword(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  if (!process.stdin.isTTY) return '';
  console.log(
    'Password: at least 10 characters, with an upper case letter, a lower case letter and a digit.',
  );
  const first = await askHidden('Password: ');
  const problem = passwordProblem(first);
  if (problem) throw new Error(problem.replace('ADMIN_PASSWORD', 'the password'));
  const second = await askHidden('Type it again: ');
  if (first !== second) throw new Error('the two passwords do not match');
  return first;
}

function required(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`${name} is required`);
  return v;
}

async function main(): Promise<void> {
  const name = required('ADMIN_NAME');
  const email = required('ADMIN_EMAIL').toLowerCase();
  const mobile = required('ADMIN_MOBILE').replace(/\D/g, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error('ADMIN_EMAIL is not an email address');
  if (!/^91[6-9][0-9]{9}$/.test(mobile))
    throw new Error('ADMIN_MOBILE must be an Indian mobile number with 91 in front (12 digits)');
  const password = await readPassword();
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);

  const prisma = new PrismaClient();
  try {
    const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
    const operations = await prisma.vertical.findUnique({ where: { code: 'OPERATIONS' } });
    const level = await prisma.level.findUnique({ where: { rank: 9 } });
    if (!adminRole || !operations || !level)
      throw new Error('reference data missing: run `pnpm db:seed` first');

    const existing = await prisma.userRole.count({ where: { roleId: adminRole.id } });
    if (existing > 0)
      throw new Error(
        'an administrator login already exists; add more administrators in the app (Users and roles)',
      );
    const clash =
      (await prisma.user.findFirst({ where: { OR: [{ email }, { mobile }] } })) ??
      (await prisma.employee.findFirst({ where: { OR: [{ email }, { mobile }] } }));
    if (clash)
      throw new Error('a login or employee with this email or mobile number already exists');

    const passwordHash = await argon2.hash(password, ARGON);
    const user = await prisma.$transaction(async (tx) => {
      const designation =
        (await tx.designation.findFirst({
          where: { name: 'System Administrator', levelId: level.id },
        })) ??
        (await tx.designation.create({
          data: { name: 'System Administrator', levelId: level.id, verticalId: operations.id },
        }));
      const employee = await tx.employee.create({
        data: {
          code: 'EMP-ADMIN-1',
          name,
          mobile,
          email,
          verticalId: operations.id,
          designationId: designation.id,
          scopeType: 'COMPANY',
          language: 'EN',
        },
      });
      const created = await tx.user.create({
        data: {
          type: 'STAFF',
          employeeId: employee.id,
          mobile,
          email,
          passwordHash,
          language: 'EN',
        },
      });
      await tx.userRole.create({ data: { userId: created.id, roleId: adminRole.id } });
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          entity: 'User',
          entityId: created.id,
          after: { type: 'STAFF', roles: ['ADMIN'], employeeId: employee.id },
          reason: 'FIRST_ADMIN_CREATED_ON_SERVER',
          device: 'create-admin script',
        },
      });
      return created;
    });
    console.log(`Administrator login created (user ${user.id}). Sign in with ${email}.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e: unknown) => {
    console.error(`create-admin: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  });
}
