import { PrismaService } from '../../../common/prisma/prisma.service';
import { normalizeMobile, normalizePhone } from '../../../common/validation/indian-formats';
import { LocationDirectory } from '../../masters/domain/aliases';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, resolveLocation, RowCheck } from './helpers';

export interface BranchRow {
  code: string;
  name: string;
  regionId: string;
  zoneId: string;
  locationId?: string;
  address?: string;
  phones: string[];
  managerEmployeeId?: string;
}

interface Ctx {
  dir: LocationDirectory;
  regions: Map<string, { id: string; zoneId: string; isActive: boolean }>;
  branches: Map<string, { id: string; name: string }>;
  people: Map<string, { id: string; active: boolean }>;
  seen: Map<string, number>;
}

export const branchesImporter: Importer<BranchRow, Ctx> = {
  type: 'branches',
  batchType: 'BRANCHES',
  permission: 'org.manage',
  loadOrder: 3,
  columns: [
    { key: 'code', required: true, example: 'PUN' },
    { key: 'name', required: true, example: 'Pune' },
    { key: 'region_code', required: true, example: 'MUM-R' },
    { key: 'phones', required: true, example: '020 2567 1234; 9822012345' },
    { key: 'city', required: false, example: 'Pune' },
    { key: 'city_state', required: false, example: 'Maharashtra' },
    { key: 'address', required: false, example: 'Shop 4, Market Yard' },
    { key: 'manager', required: false, example: 'EMP-0002' },
  ],
  prerequisites: [
    {
      missing: 'regions',
      satisfied: async (p) => (await p.region.count({ where: { isActive: true } })) > 0,
    },
  ],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const [locs, regions, branches, emps] = await Promise.all([
      prisma.location.findMany({
        select: { id: true, name: true, state: true, aliases: true, isActive: true },
      }),
      prisma.region.findMany({ select: { id: true, code: true, zoneId: true, isActive: true } }),
      prisma.branch.findMany({ select: { id: true, code: true, name: true } }),
      prisma.employee.findMany({
        where: { deletedAt: null },
        select: { id: true, code: true, mobile: true, isActive: true, status: true },
      }),
    ]);
    const people: Ctx['people'] = new Map();
    for (const e of emps)
      for (const k of [e.code, e.mobile])
        if (k)
          people.set(k.toLowerCase(), { id: e.id, active: e.isActive && e.status !== 'EXITED' });
    return {
      dir: new LocationDirectory(locs),
      regions: new Map(regions.map((r) => [r.code.toLowerCase(), r])),
      branches: new Map(branches.map((b) => [b.code.toLowerCase(), b])),
      people,
      seen: new Map(),
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<BranchRow> {
    const c = new RowCheck<BranchRow>(rowNo, raw);
    const code = c.required('code', 12).toUpperCase();
    if (code && !/^[A-Z0-9_-]{2,12}$/.test(code)) c.fail('code', 'INVALID_FORMAT');
    const name = c.required('name', 80);
    const regionCode = c.required('region_code');
    const region = regionCode ? ctx.regions.get(regionCode.toLowerCase()) : undefined;
    if (regionCode && !region) c.fail('region_code', 'REGION_NOT_FOUND', { value: regionCode });
    else if (region && !region.isActive)
      c.fail('region_code', 'REGION_INACTIVE', { value: regionCode });

    const phones: string[] = [];
    const list = c.list('phones');
    if (!list.length) c.fail('phones', 'REQUIRED');
    for (const p of list) {
      const n = normalizePhone(p);
      if (!n) c.fail('phones', 'INVALID_MOBILE', { value: p });
      else phones.push(n);
    }
    const city = c.get('city') ? resolveLocation(c, ctx.dir, 'city', 'city_state') : undefined;
    const address = c.optional('address', 500);

    let managerEmployeeId: string | undefined;
    if (c.get('manager')) {
      const key = c.get('manager');
      const p = ctx.people.get((normalizeMobile(key) ?? key).toLowerCase());
      if (!p) c.fail('manager', 'MANAGER_NOT_FOUND', { value: key });
      else if (!p.active) c.fail('manager', 'MANAGER_INACTIVE', { value: key });
      else managerEmployeeId = p.id;
    }

    let duplicateOf: ParsedRow['duplicateOf'];
    if (code) {
      const earlier = firstSeen(ctx.seen, code, rowNo);
      if (earlier !== undefined) c.fail('code', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.branches.get(code.toLowerCase());
      if (hit) duplicateOf = { id: hit.id, label: `${code} ${hit.name}` };
    }
    if (!managerEmployeeId && !c.issues.length) c.warn('manager', 'NO_BRANCH_MANAGER');
    return c.result(
      region
        ? {
            code,
            name,
            regionId: region.id,
            zoneId: region.zoneId,
            locationId: city?.id,
            address,
            phones: [...new Set(phones)],
            managerEmployeeId,
          }
        : undefined,
      duplicateOf,
    );
  },

  async commit(tx, _ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      const d = r.data as BranchRow;
      if (r.duplicateOf) {
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const before = await tx.branch.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const after = await tx.branch.update({
          where: { id: r.duplicateOf.id },
          data: {
            name: d.name,
            regionId: d.regionId,
            zoneId: d.zoneId,
            phones: d.phones,
            locationId: d.locationId ?? undefined,
            address: d.address ?? undefined,
            managerEmployeeId: d.managerEmployeeId ?? undefined,
          },
        });
        audit.push({ action: 'UPDATE', entity: 'Branch', entityId: after.id, before, after });
        updated++;
        continue;
      }
      const id = newId();
      await tx.branch.create({ data: { id, ...d, createdBy: actorId } });
      audit.push({ action: 'CREATE', entity: 'Branch', entityId: id, after: { id, ...d } });
      created++;
    }
    return { created, updated, skipped, audit };
  },
};
