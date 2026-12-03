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
import { S6_GRANTS, seedS6 } from './seed-s6';
import { PERMISSIONS } from '@atol/shared';

try {
  process.loadEnvFile('.env');
} catch {
  /* env already provided by the shell / CI */
}

const prisma = new PrismaClient();
const ARGON: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

const known = new Set<string>(PERMISSIONS);
const only = (...codes: string[]): string[] => {
  const bad = codes.filter((c) => !known.has(c));
  if (bad.length) throw new Error(`Seed references unknown permission codes: ${bad.join(', ')}`);
  return codes;
};
const withPrefix = (...prefixes: string[]): string[] =>
  PERMISSIONS.filter((c) => prefixes.some((p) => c.startsWith(p)));
// audit.view is not a general view right: only MD, Director, CFO and the administrator hold it (doc 03 matrix)
const views = PERMISSIONS.filter((c) => c.endsWith('.view') && c !== 'audit.view');
const uniq = (...lists: string[][]): string[] => [...new Set(lists.flat())];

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
  permissions: string[];
  fieldGroups: string[];
  description: string;
}
const ROLES: RoleDef[] = [
  {
    code: 'ADMIN',
    name: 'System Administrator',
    scope: 'COMPANY',
    description: 'IT administration: configuration and access, not business-data edits',
    permissions: uniq(
      withPrefix(
        'access.',
        'org.',
        'masters.',
        'config.',
        'employees.',
        'comms.',
        'import.',
        'audit.',
        'integration.',
        'maps.',
        'docs.',
      ),
      only(
        'vendors.view',
        'vendors.create',
        'vendors.manage',
        'vendors.approve',
        'email.connect',
        'clients.view',
        'clients.manage',
        'export.run',
        'announce.read',
        'announce.send',
        'dashboards.view',
        'wa.report',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'MD',
    name: 'Managing Director',
    scope: 'COMPANY',
    description: 'Company-wide read, approvals, advanced analytics',
    permissions: uniq(
      views,
      only(
        'access.approvals',
        'analytics.advanced',
        'analytics.funnels',
        'reports.export',
        'reports.registers',
        'audit.view',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'scores.league',
        'ai.use',
        'ai.ask',
        'ai.briefing',
        'rates.analysis',
        'quotes.view_all',
        'comms.cost',
        'wa.report',
      ),
    ),
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'DIRECTOR',
    name: 'Director',
    scope: 'COMPANY',
    description: 'Company-wide read, approvals, advanced analytics',
    permissions: uniq(
      views,
      only(
        'audit.view',
        'access.approvals',
        'analytics.advanced',
        'analytics.funnels',
        'reports.export',
        'reports.registers',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'scores.league',
        'ai.use',
        'ai.ask',
        'ai.briefing',
        'rates.analysis',
        'quotes.view_all',
      ),
    ),
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'CMO',
    name: 'Chief Marketing Officer',
    scope: 'COMPANY',
    description: 'Marketing vertical lead with company-wide operational read',
    permissions: uniq(
      views,
      withPrefix('enquiries.', 'clients.', 'reports.'),
      only(
        'analytics.advanced',
        'scores.view',
        'email.inbox',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'quotes.view_all',
      ),
    ),
    fieldGroups: ['client_rate', 'margin', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'CFO',
    name: 'Chief Finance Officer',
    scope: 'COMPANY',
    description: 'Commercial and financial fields; no operational edits',
    permissions: uniq(
      views,
      only(
        'audit.view',
        'reports.export',
        'reports.registers',
        'export.run',
        'employees.delegate',
        'announce.read',
        'analytics.advanced',
      ),
    ),
    fieldGroups: ['client_rate', 'margin', 'outstanding'],
  },
  {
    code: 'VP',
    name: 'Vice President',
    scope: 'VERTICAL',
    description: 'Vertical oversight',
    permissions: uniq(
      views,
      only(
        'access.approvals',
        'tasks.reassign',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'GM',
    name: 'General Manager',
    scope: 'ZONE',
    description: 'Assigned zones',
    permissions: uniq(
      views,
      only(
        'access.approvals',
        'tasks.reassign',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'ZONAL_HEAD',
    name: 'Zonal Operational Head',
    scope: 'ZONE',
    description: 'Zone operations',
    permissions: uniq(
      views,
      only(
        'tasks.reassign',
        'vendors.approve',
        'blacklist.approve',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'ownfleet.update',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'RM',
    name: 'Regional Manager',
    scope: 'REGION',
    description: 'Region operations',
    permissions: uniq(
      views,
      only(
        'tasks.reassign',
        'vendors.approve',
        'blacklist.approve',
        'quotes.approve_variance',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'ownfleet.update',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Branch Manager',
    scope: 'BRANCH',
    description: 'Branch operations and first-step approvals',
    permissions: uniq(
      views,
      only(
        'enquiries.create',
        'placements.create',
        'placements.allocate',
        'placements.confirm',
        'placements.fail',
        'placements.own_fleet',
        'quotes.assist',
        'quotes.select',
        'quotes.view_all',
        'tasks.reassign',
        'tasks.ack',
        'vendors.create',
        'vendors.manage',
        'vendors.approve',
        'blacklist.request',
        'blacklist.approve',
        'ownfleet.update',
        'access.approvals',
        'access.sessions',
        'masters.manage',
        'employees.manage',
        'import.run',
        'export.run',
        'employees.delegate',
        'announce.read',
        'supply.view_eligible_vendors',
        'wa.inbox',
        'wa.reply',
        'wa.report',
        'email.inbox',
      ),
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'OPS_EXEC',
    name: 'Operations Executive',
    scope: 'BRANCH',
    description: 'Daily placement and quote work in the branch',
    permissions: only(
      'org.view',
      'masters.view',
      'clients.view',
      'enquiries.view',
      'placements.view',
      'placements.create',
      'placements.allocate',
      'placements.confirm',
      'placements.fail',
      'placements.own_fleet',
      'quotes.assist',
      'quotes.view_all',
      'vendors.view',
      'vendors.create',
      'ownfleet.update',
      'tasks.view',
      'tasks.ack',
      'wa.inbox',
      'wa.reply',
      'email.inbox',
      'supply.view_eligible_vendors',
      'finder.view',
      'blacklist.view',
      'blacklist.request',
      'employees.delegate',
      'announce.read',
      'export.run',
      'dashboards.view',
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'MKT_EXEC',
    name: 'Marketing Executive',
    scope: 'TEAM',
    description: 'Client enquiries and rate follow-up (own and team)',
    permissions: only(
      'org.view',
      'masters.view',
      'clients.view',
      'enquiries.view',
      'enquiries.create',
      'enquiries.post',
      'enquiries.rate_sent',
      'enquiries.close',
      'enquiries.convert',
      'enquiries.client_rate',
      'placements.view',
      'placements.create',
      'quotes.select',
      'quotes.view_all',
      'feedback.view',
      'tasks.view',
      'tasks.ack',
      'supply.view_eligible_vendors',
      'finder.view',
      'employees.delegate',
      'announce.read',
      'export.run',
      'dashboards.view',
    ),
    fieldGroups: ['client_rate', 'outstanding', 'other_branch_perf'],
  },
  {
    code: 'FIN_EXEC',
    name: 'Finance Executive',
    scope: 'BRANCH',
    description: 'Registers and outstanding view',
    permissions: only(
      'org.view',
      'masters.view',
      'clients.view',
      'enquiries.view',
      'placements.view',
      'reports.registers',
      'dashboards.view',
      'employees.delegate',
      'announce.read',
      'export.run',
    ),
    fieldGroups: ['outstanding'],
  },
  {
    code: 'VENDOR',
    name: 'Partner (broker / owner)',
    scope: 'OWN',
    description:
      'Partner app user; guarded by @VendorOnly and ownership, holds no permission codes',
    permissions: [],
    fieldGroups: [],
  },
];

/** Sprint 6 analytics grants (doc 03 section 4.5; decision D-57): scorecards, league, rate analysis and import, scheduled reports, feedback. */
const S6_ANALYTICS_GRANTS: Record<string, string[]> = (() => {
  const exec = ['MD', 'DIRECTOR', 'CMO', 'VP', 'GM', 'ZONAL_HEAD', 'RM'];
  const g: Record<string, string[]> = {};
  const give = (roles: string[], ...codes: string[]) => {
    for (const r of roles) g[r] = [...(g[r] ?? []), ...codes];
  };
  give([...exec, 'BRANCH_MANAGER', 'OPS_EXEC', 'MKT_EXEC'], 'scores.view');
  give(exec, 'scores.league');
  give([...exec, 'BRANCH_MANAGER', 'MKT_EXEC', 'FIN_EXEC', 'CFO'], 'rates.analysis');
  give([...exec, 'CFO'], 'reports.schedule', 'analytics.advanced');
  give(['ADMIN'], 'scores.config', 'rates.import', 'reports.schedule');
  give([...exec, 'BRANCH_MANAGER', 'MKT_EXEC'], 'feedback.view');
  return g;
})();

/** Sprint 5 additions per role (doc 03 section 4.4): registers, exports, funnels, analytics, finder contact, cost report. */
const SPRINT5_GRANTS: Record<string, string[]> = {
  ADMIN: ['analytics.config'],
  MD: ['finder.contact'],
  DIRECTOR: ['comms.cost', 'finder.contact'],
  CMO: ['analytics.funnels', 'analytics.config', 'comms.cost', 'finder.contact'],
  CFO: ['analytics.funnels', 'comms.cost'],
  VP: [
    'reports.registers',
    'reports.export',
    'analytics.funnels',
    'analytics.advanced',
    'comms.cost',
    'finder.contact',
  ],
  GM: [
    'reports.registers',
    'reports.export',
    'analytics.funnels',
    'analytics.advanced',
    'finder.contact',
  ],
  ZONAL_HEAD: [
    'reports.registers',
    'reports.export',
    'analytics.funnels',
    'analytics.advanced',
    'finder.contact',
  ],
  RM: [
    'reports.registers',
    'reports.export',
    'analytics.funnels',
    'analytics.advanced',
    'finder.contact',
  ],
  BRANCH_MANAGER: ['reports.registers', 'reports.export', 'analytics.funnels', 'finder.contact'],
  OPS_EXEC: ['reports.registers', 'reports.export', 'finder.contact'],
  MKT_EXEC: ['reports.registers', 'reports.export', 'analytics.funnels', 'finder.contact'],
  FIN_EXEC: ['reports.export'],
};

/** Email and AI grants per role (doc 03 sections 4.3 and 4.4; D-47): inbox, reply, scorecard, AI use, briefing, ask. */
const EMAIL_AI_GRANTS: Record<string, string[]> = {
  ADMIN: ['email.inbox', 'email.connect', 'config.ai'],
  MD: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  DIRECTOR: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  CMO: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  CFO: ['ai.use', 'ai.briefing', 'ai.ask'],
  VP: ['email.inbox', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  GM: ['email.inbox', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  ZONAL_HEAD: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  RM: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing', 'ai.ask'],
  BRANCH_MANAGER: ['email.inbox', 'email.reply', 'email.report', 'ai.use', 'ai.briefing'],
  OPS_EXEC: ['email.inbox', 'email.reply', 'ai.use'],
  MKT_EXEC: ['email.inbox', 'email.reply', 'ai.use', 'ai.ask'],
};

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
  // doc 03 section 4.4: rate benchmarks / vendor rates (rates.view) for every staff role except System Admin and the partner
  for (const r of ROLES) {
    if (r.code !== 'ADMIN' && r.code !== 'VENDOR' && !r.permissions.includes('rates.view'))
      r.permissions = [...r.permissions, 'rates.view'];
  }
  // doc 03 section 4.4 (Sprint 5): dashboards, registers, exports, funnels, finder and cost report grants that were not seeded yet
  for (const r of ROLES) {
    const extra = [
      ...(SPRINT5_GRANTS[r.code] ?? []),
      ...(EMAIL_AI_GRANTS[r.code] ?? []),
      ...(S6_GRANTS[r.code] ?? []),
      ...(S6_ANALYTICS_GRANTS[r.code] ?? []),
    ];
    r.permissions = [...new Set([...r.permissions, ...extra])];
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
    for (const code of r.permissions) {
      const permissionId = permissionIds.get(code) as string;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        create: { roleId: role.id, permissionId },
        update: {},
      });
    }
    if (!r.permissions.includes('audit.view'))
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

async function seedUsers(roleIds: Map<string, string>, org: Awaited<ReturnType<typeof seedOrg>>) {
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
        passwordHash: await hash(p.password),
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

async function main(): Promise<void> {
  const permissionIds = await seedPermissions();
  const roleIds = await seedRoles(permissionIds);
  const org = await seedOrg();
  await seedMasters(prisma, org);
  await seedWhatsAppReference(prisma);
  await seedS6(prisma);
  // Demo users have published passwords: never create them in production.
  if (process.env.NODE_ENV === 'production') {
    console.log('NODE_ENV=production: skipping demo users. Create the first admin manually.');
  } else {
    await seedUsers(roleIds, org);
    await seedSupply(prisma, org);
    await seedDemand(prisma, roleIds, hash);
    await seedWhatsAppDemo(prisma);
    await seedTasks(prisma, roleIds);
    await seedQuotes(prisma);
    await seedEmail(prisma);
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
