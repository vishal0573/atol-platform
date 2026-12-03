import { Language, ScopeType } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { normalizeMobile } from '../../../common/validation/indian-formats';
import { aliasKey } from '../../masters/domain/aliases';
import { findReportingLoop } from '../../org/domain/reporting-line';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, RowCheck } from './helpers';

const SCOPES = ['COMPANY', 'ZONE', 'REGION', 'BRANCH'] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface EmployeeRow {
  code?: string;
  name: string;
  mobile: string;
  email?: string;
  verticalId: string;
  designationId: string;
  scopeType: ScopeType;
  scopeId?: string;
  homeBranchId?: string;
  language: Language;
  joinedOn?: Date;
  /** reference resolved to an existing employee id, or (for in-file references) the mobile of another row */
  managerExisting?: string;
  managerMobile?: string;
}

interface Ctx {
  verticals: Map<string, { id: string; code: string }>;
  designations: Map<
    string,
    { id: string; levelId: string; verticalId: string | null; levelOn: Map<string, boolean> }
  >;
  levelOff: Set<string>; // verticalId|levelId
  zones: Map<string, string>;
  regions: Map<string, string>;
  branches: Map<string, string>;
  byMobile: Map<string, { id: string; name: string }>;
  byCode: Map<string, { id: string; name: string }>;
  byEmail: Map<string, { id: string; name: string }>;
  vendorMobiles: Map<string, string>;
  managerById: Map<string, string | null>;
  seenMobile: Map<string, number>;
  seenCode: Map<string, number>;
  seenEmail: Map<string, number>;
  fileCodes: Map<string, string>; // lower(code) -> mobile of the row that declares it
  fileMobiles: Set<string>;
}

export const employeesImporter: Importer<EmployeeRow, Ctx> = {
  type: 'employees',
  batchType: 'EMPLOYEES',
  permission: 'employees.manage',
  loadOrder: 4,
  columns: [
    { key: 'name', required: true, example: 'Ravi Kulkarni' },
    { key: 'mobile', required: true, example: '9822012345' },
    {
      key: 'vertical',
      required: true,
      example: 'OPERATIONS',
      allowed: ['MARKETING', 'OPERATIONS', 'FINANCE'],
    },
    { key: 'designation', required: true, example: 'Operations Executive' },
    { key: 'scope_type', required: true, example: 'BRANCH', allowed: SCOPES },
    { key: 'scope_code', required: false, example: 'PUN' },
    { key: 'code', required: false, example: 'EMP-0101' },
    { key: 'email', required: false, example: 'ravi@example.com' },
    { key: 'home_branch', required: false, example: 'PUN' },
    { key: 'manager', required: false, example: 'EMP-0002' },
    { key: 'language', required: false, example: 'EN', allowed: ['EN', 'HI'] },
    { key: 'joined_on', required: false, example: '2026-04-01' },
  ],
  prerequisites: [
    { missing: 'branches', satisfied: async (p) => (await p.branch.count()) > 0 },
    {
      missing: 'designations',
      satisfied: async (p) => (await p.designation.count({ where: { isActive: true } })) > 0,
    },
  ],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const [verticals, designations, vls, zones, regions, branches, emps, contacts] =
      await Promise.all([
        prisma.vertical.findMany({ select: { id: true, code: true, name: true } }),
        prisma.designation.findMany({
          where: { isActive: true },
          select: { id: true, name: true, levelId: true, verticalId: true },
        }),
        prisma.verticalLevel.findMany({
          where: { isEnabled: false },
          select: { verticalId: true, levelId: true },
        }),
        prisma.zone.findMany({ select: { id: true, code: true } }),
        prisma.region.findMany({ select: { id: true, code: true } }),
        prisma.branch.findMany({ select: { id: true, code: true } }),
        prisma.employee.findMany({
          where: { deletedAt: null },
          select: { id: true, name: true, code: true, mobile: true, email: true, managerId: true },
        }),
        prisma.vendorContact.findMany({ select: { mobile: true, name: true } }),
      ]);
    const vmap = new Map<string, { id: string; code: string }>();
    for (const v of verticals) {
      vmap.set(v.code.toLowerCase(), v);
      vmap.set(v.name.toLowerCase(), v);
    }
    const dmap: Ctx['designations'] = new Map();
    for (const d of designations)
      dmap.set(`${aliasKey(d.name)}|${d.verticalId ?? ''}`, {
        id: d.id,
        levelId: d.levelId,
        verticalId: d.verticalId,
        levelOn: new Map(),
      });
    return {
      verticals: vmap,
      designations: dmap,
      levelOff: new Set(vls.map((v) => `${v.verticalId}|${v.levelId}`)),
      zones: new Map(zones.map((z) => [z.code.toLowerCase(), z.id])),
      regions: new Map(regions.map((r) => [r.code.toLowerCase(), r.id])),
      branches: new Map(branches.map((b) => [b.code.toLowerCase(), b.id])),
      byMobile: new Map(emps.map((e) => [e.mobile, e])),
      byCode: new Map(emps.filter((e) => e.code).map((e) => [(e.code as string).toLowerCase(), e])),
      byEmail: new Map(
        emps.filter((e) => e.email).map((e) => [(e.email as string).toLowerCase(), e]),
      ),
      vendorMobiles: new Map(contacts.map((c) => [c.mobile, c.name])),
      managerById: new Map(emps.map((e) => [e.id, e.managerId])),
      seenMobile: new Map(),
      seenCode: new Map(),
      seenEmail: new Map(),
      fileCodes: new Map(),
      fileMobiles: new Set(),
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<EmployeeRow> {
    const c = new RowCheck<EmployeeRow>(rowNo, raw);
    const name = c.required('name', 100);
    const mobile = normalizeMobile(c.get('mobile')) ?? '';
    if (!c.get('mobile')) c.fail('mobile', 'REQUIRED');
    else if (!mobile) c.fail('mobile', 'INVALID_MOBILE');
    const code = c.optional('code', 20)?.toUpperCase();
    if (code && !/^[A-Z0-9_-]{2,20}$/.test(code)) c.fail('code', 'INVALID_FORMAT');
    const email = c.get('email').toLowerCase() || undefined;
    if (email && !EMAIL.test(email)) c.fail('email', 'INVALID_FORMAT');

    const vText = c.required('vertical');
    const vertical = vText ? ctx.verticals.get(vText.toLowerCase()) : undefined;
    if (vText && !vertical) c.fail('vertical', 'VERTICAL_NOT_FOUND', { value: vText });
    const dText = c.required('designation');
    const designation =
      vertical && dText
        ? (ctx.designations.get(`${aliasKey(dText)}|${vertical.id}`) ??
          ctx.designations.get(`${aliasKey(dText)}|`))
        : undefined;
    if (vertical && dText && !designation)
      c.fail('designation', 'DESIGNATION_NOT_FOUND', { value: dText });
    if (vertical && designation && ctx.levelOff.has(`${vertical.id}|${designation.levelId}`))
      c.fail('designation', 'LEVEL_OFF', { value: dText });

    const scopeType = c.oneOf('scope_type', SCOPES);
    let scopeId: string | undefined;
    if (scopeType && scopeType !== 'COMPANY') {
      const sc = c.get('scope_code');
      if (!sc) c.fail('scope_code', 'REQUIRED');
      else {
        const map =
          scopeType === 'ZONE' ? ctx.zones : scopeType === 'REGION' ? ctx.regions : ctx.branches;
        scopeId = map.get(sc.toLowerCase());
        if (!scopeId) c.fail('scope_code', 'SCOPE_NOT_FOUND', { value: sc, scope: scopeType });
      }
    }
    let homeBranchId: string | undefined = scopeType === 'BRANCH' ? scopeId : undefined;
    if (c.get('home_branch')) {
      homeBranchId = ctx.branches.get(c.get('home_branch').toLowerCase());
      if (!homeBranchId) c.fail('home_branch', 'BRANCH_NOT_FOUND', { value: c.get('home_branch') });
    }
    const language = c.oneOf('language', ['EN', 'HI'] as const, false) ?? 'EN';
    let joinedOn: Date | undefined;
    if (c.get('joined_on')) {
      const d = new Date(`${c.get('joined_on').slice(0, 10)}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) c.fail('joined_on', 'INVALID_FORMAT');
      else joinedOn = d;
    }

    // manager: an existing employee (code or mobile) or another row of this file (resolved at commit)
    let managerExisting: string | undefined;
    let managerMobile: string | undefined;
    if (c.get('manager')) {
      const key = c.get('manager');
      const m = normalizeMobile(key);
      const existing = ctx.byCode.get(key.toLowerCase()) ?? (m ? ctx.byMobile.get(m) : undefined);
      if (existing) managerExisting = existing.id;
      else managerMobile = m ?? `code:${key.toLowerCase()}`;
    }

    // uniqueness
    let duplicateOf: ParsedRow['duplicateOf'];
    if (mobile) {
      const earlier = firstSeen(ctx.seenMobile, mobile, rowNo);
      if (earlier !== undefined) c.fail('mobile', 'DUPLICATE_IN_FILE', { row: earlier });
      const vend = ctx.vendorMobiles.get(mobile);
      if (vend) c.fail('mobile', 'MOBILE_TAKEN', { name: vend });
      const hit = ctx.byMobile.get(mobile);
      if (hit) duplicateOf = { id: hit.id, label: hit.name };
      ctx.fileMobiles.add(mobile);
    }
    if (code) {
      const earlier = firstSeen(ctx.seenCode, code, rowNo);
      if (earlier !== undefined) c.fail('code', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.byCode.get(code.toLowerCase());
      if (hit && hit.id !== duplicateOf?.id)
        c.fail('code', 'DUPLICATE_EXISTING', { name: hit.name });
      if (mobile) ctx.fileCodes.set(code.toLowerCase(), mobile);
    }
    if (email) {
      const earlier = firstSeen(ctx.seenEmail, email, rowNo);
      if (earlier !== undefined) c.fail('email', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.byEmail.get(email);
      if (hit && hit.id !== duplicateOf?.id)
        c.fail('email', 'DUPLICATE_EXISTING', { name: hit.name });
    }
    return c.result(
      vertical && designation && scopeType
        ? {
            code,
            name,
            mobile,
            email,
            verticalId: vertical.id,
            designationId: designation.id,
            scopeType,
            scopeId,
            homeBranchId,
            language,
            joinedOn,
            managerExisting,
            managerMobile,
          }
        : undefined,
      duplicateOf,
    );
  },

  /** In-file manager references must exist in the file; loops across existing + new people are rejected. */
  crossValidate(ctx, rows): void {
    const byMobile = new Map<string, ParsedRow<EmployeeRow>>();
    for (const r of rows) if (r.data) byMobile.set(r.data.mobile, r);
    const graph = new Map(ctx.managerById);
    const nodeOf = (r: ParsedRow<EmployeeRow>) =>
      r.duplicateOf?.id ?? `new:${(r.data as EmployeeRow).mobile}`;
    for (const r of rows) {
      const d = r.data;
      if (!d) continue;
      let manager: string | null = d.managerExisting ?? null;
      if (d.managerMobile) {
        const ref = d.managerMobile.startsWith('code:')
          ? [...byMobile.values()].find(
              (x) => x.data?.code?.toLowerCase() === (d.managerMobile as string).slice(5),
            )
          : byMobile.get(d.managerMobile);
        if (!ref)
          r.issues.push({
            column: 'manager',
            code: 'MANAGER_NOT_FOUND',
            params: { value: r.raw['manager'] ?? '' },
          });
        else manager = nodeOf(ref);
      }
      graph.set(nodeOf(r), manager);
    }
    const loop = findReportingLoop(graph);
    if (loop) {
      for (const r of rows) {
        if (r.data && loop.includes(nodeOf(r)))
          r.issues.push({ column: 'manager', code: 'REPORTING_LOOP' });
      }
    }
    for (const r of rows)
      if (r.issues.length) {
        r.data = undefined;
        r.duplicateOf = undefined;
      }
  },

  async commit(tx, _ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const idByMobile = new Map<string, string>();
    const idByCode = new Map<string, string>();
    const todo: { id: string; row: EmployeeRow }[] = [];

    for (const r of rows) {
      const d = r.data as EmployeeRow;
      if (r.duplicateOf) {
        idByMobile.set(d.mobile, r.duplicateOf.id);
        if (d.code) idByCode.set(d.code.toLowerCase(), r.duplicateOf.id);
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const before = await tx.employee.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const after = await tx.employee.update({
          where: { id: r.duplicateOf.id },
          data: {
            name: d.name,
            email: d.email ?? undefined,
            designationId: d.designationId,
            scopeType: d.scopeType,
            scopeId: d.scopeId ?? null,
            homeBranchId: d.homeBranchId ?? undefined,
            language: d.language,
          },
        });
        audit.push({ action: 'UPDATE', entity: 'Employee', entityId: after.id, before, after });
        todo.push({ id: after.id, row: d });
        updated++;
        continue;
      }
      const id = newId();
      idByMobile.set(d.mobile, id);
      if (d.code) idByCode.set(d.code.toLowerCase(), id);
      await tx.employee.create({
        data: {
          id,
          code: d.code,
          name: d.name,
          mobile: d.mobile,
          email: d.email,
          verticalId: d.verticalId,
          designationId: d.designationId,
          scopeType: d.scopeType,
          scopeId: d.scopeId ?? null,
          homeBranchId: d.homeBranchId ?? null,
          language: d.language,
          joinedOn: d.joinedOn,
          createdBy: actorId,
        },
      });
      audit.push({ action: 'CREATE', entity: 'Employee', entityId: id, after: { id, ...d } });
      todo.push({ id, row: d });
      created++;
    }
    // reporting lines last, so rows may reference people defined later in the file
    for (const { id, row } of todo) {
      const managerId =
        row.managerExisting ??
        (row.managerMobile
          ? row.managerMobile.startsWith('code:')
            ? idByCode.get(row.managerMobile.slice(5))
            : idByMobile.get(row.managerMobile)
          : undefined);
      if (managerId && managerId !== id)
        await tx.employee.update({ where: { id }, data: { managerId } });
    }
    return { created, updated, skipped, audit };
  },
};
