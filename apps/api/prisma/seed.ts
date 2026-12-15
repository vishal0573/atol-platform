/* Idempotent seed: reference data + local demo users. Safe to re-run (everything is an upsert / find-or-create).
 * Demo credentials below are for LOCAL development only. */
import * as argon2 from 'argon2';
import { DataScope, Employee, PrismaClient, VerticalCode } from '@prisma/client';
import { seedDemand } from './seed-demand';
import { seedQuotes } from './seed-quotes';
import { seedMasters } from './seed-masters';
import { seedSupply } from './seed-supply';
import { seedWhatsAppDemo, seedWhatsAppReference } from './seed-whatsapp';
import { seedTasks } from './seed-tasks';
import { seedEmail } from './seed-email';
import { seedS6 } from './seed-s6';
import { PERMISSIONS } from '@atol/shared';
import {
  GRANT_REVOKES,
  ROLE_GRANTS,
  SYSTEM_ROLE_CODES,
  type SystemRoleCode,
} from './seed/role-grants';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided by the shell / CI */
}

const prisma = new PrismaClient();
const ARGON = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} satisfies argon2.HashOptions;

// ---------------------------------------------------------------- hierarchy (docs/product/03 section 1)
const LEVELS = [
  { rank: 1, name: 'Managing Director' },
  { rank: 2, name: 'Director' },
  { rank: 3, name: 'Chief Officer (CMO / CFO / COO)' },
  { rank: 4, name: 'Vice President' },
  { rank: 5, name: 'General Manager' },
  { rank: 6, name: 'Zonal Operational Head' },
  { rank: 7, name: 'Regional Manager' },
  { rank: 8, name: 'Branch Manager' },
  { rank: 9, name: 'Executive' },
];
const VERTICALS: { code: VerticalCode; name: string }[] = [
  { code: 'MARKETING', name: 'Marketing' },
  { code: 'OPERATIONS', name: 'Operations' },
  { code: 'FINANCE', name: 'Finance' },
];
/** Levels that are OFF at go-live: Marketing VP/GM/RM/BM (R-42), COO level (Q-20). */
const LEVEL_OFF: Record<VerticalCode, number[]> = {
  MARKETING: [4, 5, 7, 8],
  OPERATIONS: [3],
  FINANCE: [4, 5, 6, 7, 8],
};

// ---------------------------------------------------------------- roles (docs/architecture/06 section 3.1)
interface RoleDef {
  code: string;
  name: string;
  scope: DataScope;
  fieldGroups: string[];
  description: string;
}
const ROLES: RoleDef[] = [
  {
    code: 'ADMIN',
    name: 'System Administrator',
    scope: 'COMPANY',
    description: 'IT administration: configuration and access, not business-data edits',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'MD',
    name: 'Managing Director',
    scope: 'COMPANY',
    description: 'Company-wide read, approvals, advanced analytics',
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'DIRECTOR',
    name: 'Director',
    scope: 'COMPANY',
    description: 'Company-wide read, approvals, advanced analytics',
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'CMO',
    name: 'Chief Marketing Officer',
    scope: 'COMPANY',
    description: 'Marketing vertical lead with company-wide operational read',
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'CFO',
    name: 'Chief Finance Officer',
    scope: 'COMPANY',
    description: 'Commercial and financial fields; no operational edits',
    fieldGroups: ['client_rate', 'margin', 'outstanding'],
  },
  {
    code: 'VP',
    name: 'Vice President',
    scope: 'VERTICAL',
    description: 'Vertical oversight',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'GM',
    name: 'General Manager',
    scope: 'ZONE',
    description: 'Assigned zones',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'ZONAL_HEAD',
    name: 'Zonal Operational Head',
    scope: 'ZONE',
    description: 'Zone operations',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'RM',
    name: 'Regional Manager',
    scope: 'REGION',
    description: 'Region operations',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Branch Manager',
    scope: 'BRANCH',
    description: 'Branch operations and first-step approvals',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'OPS_EXEC',
    name: 'Operations Executive',
    scope: 'BRANCH',
    description: 'Daily placement and quote work in the branch',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'MKT_EXEC',
    name: 'Marketing Executive',
    scope: 'TEAM',
    description: 'Client enquiries and rate follow-up (own and team)',
    fieldGroups: ['client_rate', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'FIN_EXEC',
    name: 'Finance Executive',
    scope: 'BRANCH',
    description: 'Registers and outstanding view',
    fieldGroups: ['outstanding'],
  },
  {
    code: 'VENDOR',
    name: 'Partner (broker / owner)',
    scope: 'OWN',
    description:
      'Partner app user; guarded by @VendorOnly and ownership, holds no permission codes',
    fieldGroups: [],
  },
];

const FIELD_GROUPS = [
  { code: 'client_rate', name: 'Client rate' },
  { code: 'margin', name: 'Margin' },
  { code: 'outstanding', name: 'Outstanding' },
  { code: 'other_branch_perf', name: 'Other branch performance' },
];

const hash = (plain: string) => argon2.hash(plain, ARGON);

async function seedPermissions(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const code of PERMISSIONS) {
    const [module = code, action = ''] = code.split('.');
    const row = await prisma.permission.upsert({
      where: { code },
      create: { code, module, action },
      update: { module, action },
    });
    ids.set(code, row.id);
  }
  return ids;
}

/**
 * Seeds are additive, so a grant that the reconciliation removed is revoked here, once per revoke id (marker in
 * `settings`), only on system roles. Custom roles an administrator created, and later edits of the system roles,
 * are never touched again.
 */
async function applyGrantRevokes(): Promise<void> {
  const key = 'seed.grant_revokes';
  const marker = await prisma.setting.findFirst({ where: { key, scope: 'GLOBAL', scopeId: null } });
  const applied: string[] = Array.isArray(marker?.value) ? (marker.value as string[]) : [];
  const done = new Set(applied);
  for (const revoke of GRANT_REVOKES) {
    if (done.has(revoke.id)) continue;
    for (const [roleCode, codes] of Object.entries(revoke.grants)) {
      await prisma.rolePermission.deleteMany({
        where: {
          role: { code: roleCode, isSystem: true },
          permission: { code: { in: [...codes] } },
        },
      });
    }
    done.add(revoke.id);
  }
  if (done.size === applied.length) return;
  const value = [...done];
  if (marker) await prisma.setting.update({ where: { id: marker.id }, data: { value } });
  else await prisma.setting.create({ data: { key, scope: 'GLOBAL', value } });
}

async function seedRoles(permissionIds: Map<string, string>): Promise<Map<string, string>> {
  const groupIds = new Map<string, string>();
  for (const g of FIELD_GROUPS) {
    const row = await prisma.fieldGroup.upsert({
      where: { code: g.code },
      create: g,
      update: { name: g.name },
    });
    groupIds.set(g.code, row.id);
  }
  const roleIds = new Map<string, string>();
  // Grants come from one file (prisma/seed/role-grants.ts), reconciled with doc 03; see docs/process/13-permission-reconciliation.md.
  const known = new Set<string>(PERMISSIONS);
  for (const code of SYSTEM_ROLE_CODES) {
    const bad = ROLE_GRANTS[code].filter((c) => !known.has(c));
    if (bad.length)
      throw new Error(`Role ${code} grants unknown permission codes: ${bad.join(', ')}`);
  }
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      create: {
        code: r.code,
        name: r.name,
        dataScope: r.scope,
        isSystem: true,
        description: r.description,
      },
      update: { name: r.name, description: r.description },
    });
    roleIds.set(r.code, role.id);
    const grants = ROLE_GRANTS[r.code as SystemRoleCode];
    if (!grants) throw new Error(`No grants defined for role ${r.code}`);
    for (const code of grants) {
      const permissionId = permissionIds.get(code) as string;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        create: { roleId: role.id, permissionId },
        update: {},
      });
    }
    if (!grants.includes('audit.view'))
      await prisma.rolePermission.deleteMany({
        where: { roleId: role.id, permission: { code: 'audit.view' } },
      });
    for (const g of r.fieldGroups) {
      const fieldGroupId = groupIds.get(g) as string;
      await prisma.roleFieldGroup.upsert({
        where: { roleId_fieldGroupId: { roleId: role.id, fieldGroupId } },
        create: { roleId: role.id, fieldGroupId },
        update: {},
      });
    }
  }
  await applyGrantRevokes();
  return roleIds;
}

async function seedOrg() {
  const levelIds = new Map<number, string>();
  for (const l of LEVELS) {
    const row = await prisma.level.upsert({
      where: { rank: l.rank },
      create: l,
      update: { name: l.name },
    });
    levelIds.set(l.rank, row.id);
  }
  const verticalIds = new Map<VerticalCode, string>();
  for (const v of VERTICALS) {
    const row = await prisma.vertical.upsert({
      where: { code: v.code },
      create: v,
      update: { name: v.name },
    });
    verticalIds.set(v.code, row.id);
    for (const l of LEVELS) {
      const verticalId = row.id;
      const levelId = levelIds.get(l.rank) as string;
      const isEnabled = !LEVEL_OFF[v.code].includes(l.rank);
      await prisma.verticalLevel.upsert({
        where: { verticalId_levelId: { verticalId, levelId } },
        create: { verticalId, levelId, isEnabled },
        update: {},
      });
    }
  }

  const zones: Record<string, string> = {};
  for (const z of [
    { code: 'EAST', name: 'East' },
    { code: 'NORTH', name: 'North' },
    { code: 'SOUTH', name: 'South' },
    { code: 'WEST', name: 'West' },
  ]) {
    zones[z.code] = (
      await prisma.zone.upsert({ where: { code: z.code }, create: z, update: { name: z.name } })
    ).id;
  }
  const regions: Record<string, string> = {};
  for (const r of [
    { code: 'MUM-R', name: 'Mumbai Region', zone: 'WEST' },
    { code: 'DEL-R', name: 'Delhi NCR Region', zone: 'NORTH' },
    { code: 'CHE-R', name: 'Chennai Region', zone: 'SOUTH' },
    { code: 'KOL-R', name: 'Kolkata Region', zone: 'EAST' },
  ]) {
    regions[r.code] = (
      await prisma.region.upsert({
        where: { code: r.code },
        create: { code: r.code, name: r.name, zoneId: zones[r.zone] as string },
        update: { name: r.name },
      })
    ).id;
  }
  const branches: Record<string, { id: string }> = {};
  for (const b of [
    { code: 'MUM', name: 'Mumbai', region: 'MUM-R', zone: 'WEST' },
    { code: 'PUN', name: 'Pune', region: 'MUM-R', zone: 'WEST' },
    { code: 'DEL', name: 'Delhi', region: 'DEL-R', zone: 'NORTH' },
    { code: 'CHE', name: 'Chennai', region: 'CHE-R', zone: 'SOUTH' },
    { code: 'KOL', name: 'Kolkata', region: 'KOL-R', zone: 'EAST' },
  ]) {
    branches[b.code] = await prisma.branch.upsert({
      where: { code: b.code },
      create: {
        code: b.code,
        name: b.name,
        regionId: regions[b.region] as string,
        zoneId: zones[b.zone] as string,
      },
      update: { name: b.name },
      select: { id: true },
    });
  }
  return { levelIds, verticalIds, zones, regions, branches };
}

async function designation(name: string, levelId: string, verticalId: string): Promise<string> {
  const found = await prisma.designation.findFirst({ where: { name, levelId } });
  return (found ?? (await prisma.designation.create({ data: { name, levelId, verticalId } }))).id;
}

/** Demo sign-ins. `override` (UAT demo mode) replaces the published passwords and leaves out the demo administrator. */
async function seedUsers(
  roleIds: Map<string, string>,
  org: Awaited<ReturnType<typeof seedOrg>>,
  override?: string,
) {
  const ops = org.verticalIds.get('OPERATIONS') as string;
  const mumbai = (org.branches['MUM'] as { id: string }).id;
  const lvl = (rank: number) => org.levelIds.get(rank) as string;

  const people = [
    {
      email: 'admin@atol.local',
      password: 'Admin@12345',
      name: 'ATOL Administrator',
      mobile: '919800000001',
      code: 'EMP-0001',
      role: 'ADMIN',
      title: 'System Administrator',
      rank: 9,
      scopeType: 'COMPANY' as const,
      scopeId: null as string | null,
      branchId: null as string | null,
      managerId: null as string | null,
    },
    {
      // company-wide management view (dashboards, briefing, management app)
      email: 'md@atol.local',
      password: 'Demo@12345',
      name: 'Managing Director (demo)',
      mobile: '919800000009',
      code: 'EMP-0009',
      role: 'MD',
      title: 'Managing Director',
      rank: 1,
      scopeType: 'COMPANY' as const,
      scopeId: null as string | null,
      branchId: null as string | null,
      managerId: null as string | null,
    },
    {
      email: 'bm.mumbai@atol.local',
      password: 'Demo@12345',
      name: 'Mumbai Branch Manager',
      mobile: '919800000002',
      code: 'EMP-0002',
      role: 'BRANCH_MANAGER',
      title: 'Branch Manager',
      rank: 8,
      scopeType: 'BRANCH' as const,
      scopeId: mumbai,
      branchId: mumbai,
      managerId: null,
    },
    {
      email: 'exec.mumbai@atol.local',
      password: 'Demo@12345',
      name: 'Mumbai Operations Executive',
      mobile: '919800000003',
      code: 'EMP-0003',
      role: 'OPS_EXEC',
      title: 'Operations Executive',
      rank: 9,
      scopeType: 'BRANCH' as const,
      scopeId: mumbai,
      branchId: mumbai,
      managerId: 'BM',
    },
  ];

  let bmEmployeeId: string | null = null;
  for (const p of people) {
    if (override && p.role === 'ADMIN') continue;
    const designationId = await designation(p.title, lvl(p.rank), ops);
    const managerId: string | null = p.managerId === 'BM' ? bmEmployeeId : p.managerId;
    const employee: Employee = await prisma.employee.upsert({
      where: { email: p.email },
      create: {
        code: p.code,
        name: p.name,
        mobile: p.mobile,
        email: p.email,
        verticalId: ops,
        designationId,
        scopeType: p.scopeType,
        scopeId: p.scopeId,
        homeBranchId: p.branchId,
        managerId,
        language: 'EN',
      },
      update: {
        name: p.name,
        designationId,
        scopeType: p.scopeType,
        scopeId: p.scopeId,
        homeBranchId: p.branchId,
        managerId,
      },
    });
    if (p.role === 'BRANCH_MANAGER') {
      bmEmployeeId = employee.id;
      await prisma.branch.update({
        where: { id: mumbai },
        data: { managerEmployeeId: employee.id },
      });
    }
    const user = await prisma.user.upsert({
      where: { employeeId: employee.id },
      create: {
        type: 'STAFF',
        employeeId: employee.id,
        mobile: p.mobile,
        email: p.email,
        passwordHash: await hash(override ?? p.password),
        language: 'EN',
      },
      // re-seeding unlocks the demo accounts but does not touch an existing password hash
      update: {
        email: p.email,
        mobile: p.mobile,
        status: 'ACTIVE',
        failedLogins: 0,
        lockedUntil: null,
      },
    });
    const roleId = roleIds.get(p.role) as string;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId } },
      create: { userId: user.id, roleId },
      update: {},
    });
  }

  // Demo partner (vendor) with OTP login
  const vendor = await prisma.vendor.upsert({
    where: { code: 'DEMO-V1' },
    create: {
      code: 'DEMO-V1',
      type: 'OWNER',
      firm: 'Demo Transport Co',
      status: 'ACTIVE',
      appStatus: 'ACTIVE',
      language: 'HI',
      onboardingBranchId: mumbai,
    },
    update: { status: 'ACTIVE', appStatus: 'ACTIVE' },
  });
  const contact = await prisma.vendorContact.upsert({
    where: { mobile: '919876543210' },
    create: {
      vendorId: vendor.id,
      name: 'Demo Owner',
      mobile: '919876543210',
      whatsapp: '919876543210',
      isPrimary: true,
    },
    update: { vendorId: vendor.id, isActive: true },
  });
  const vendorUser = await prisma.user.upsert({
    where: { vendorContactId: contact.id },
    create: { type: 'VENDOR', vendorContactId: contact.id, mobile: '919876543210', language: 'HI' },
    update: { status: 'ACTIVE' },
  });
  const vendorRoleId = roleIds.get('VENDOR') as string;
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: vendorUser.id, roleId: vendorRoleId } },
    create: { userId: vendorUser.id, roleId: vendorRoleId },
    update: {},
  });
}

function demoMode(env: NodeJS.ProcessEnv = process.env): { run: boolean; password?: string } {
  if (env.NODE_ENV !== 'production') return { run: true };
  if (env.SEED_DEMO !== 'yes') return { run: false };
  if (env.APP_ENV === 'production') {
    throw new Error(
      'SEED_DEMO=yes is refused on APP_ENV=production: demo data never goes to the live system.',
    );
  }
  const password = env.DEMO_PASSWORD ?? '';
  if (password.length < 12) {
    throw new Error('SEED_DEMO=yes needs DEMO_PASSWORD (12+ characters) for the demo sign-ins.');
  }
  return { run: true, password };
}

async function main(): Promise<void> {
  const demo = demoMode(); // checked first: a refused demo run changes nothing
  const permissionIds = await seedPermissions();
  const roleIds = await seedRoles(permissionIds);
  const org = await seedOrg();
  await seedMasters(prisma, org);
  await seedWhatsAppReference(prisma);
  await seedS6(prisma);
  // Demo users have published passwords: never create them in production. A UAT/demo server (APP_ENV other than
  // production) can opt in with SEED_DEMO=yes and DEMO_PASSWORD, which replaces the published passwords.
  if (demo.run) {
    await seedUsers(roleIds, org, demo.password);
    await seedSupply(prisma, org);
    await seedDemand(prisma, roleIds, hash, demo.password);
    await seedWhatsAppDemo(prisma);
    await seedTasks(prisma, roleIds);
    await seedQuotes(prisma);
    await seedEmail(prisma);
  } else {
    console.log(
      'NODE_ENV=production: skipping demo users. Create the first admin with `pnpm db:create-admin` (see docs/runbooks/deploy-plesk.md).',
    );
  }
  console.log(
    `Seed complete: ${PERMISSIONS.length} permissions, ${ROLES.length} roles, ${LEVELS.length} levels, zones E/N/S/W, demo users ready.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
