import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { aliasKey, cleanAliases } from '../../masters/domain/aliases';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, RowCheck } from './helpers';

export interface LocationRow {
  name: string;
  state: string;
  district?: string;
  pin?: string;
  lat?: number;
  lng?: number;
  aliases: string[];
}

interface Ctx {
  byKey: Map<string, { id: string; name: string; state: string; aliases: string[] }>;
  /** alias/name key -> owning location (existing data) */
  owner: Map<string, { id: string; name: string }>;
  seenLocation: Map<string, number>;
  seenAlias: Map<string, number>;
}

const locKey = (name: string, state: string) => `${aliasKey(name)}|${aliasKey(state)}`;

export const locationsImporter: Importer<LocationRow, Ctx> = {
  type: 'locations',
  batchType: 'LOCATIONS',
  permission: 'masters.manage',
  loadOrder: 5,
  columns: [
    { key: 'name', required: true, example: 'Bengaluru' },
    { key: 'state', required: true, example: 'Karnataka' },
    { key: 'district', required: false, example: 'Bengaluru Urban' },
    { key: 'pin', required: false, example: '560001' },
    { key: 'lat', required: false, example: '12.9716' },
    { key: 'lng', required: false, example: '77.5946' },
    { key: 'aliases', required: false, example: 'Bangalore; Blr' },
  ],
  prerequisites: [],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const rows = await prisma.location.findMany({
      select: { id: true, name: true, state: true, aliases: true },
    });
    const byKey: Ctx['byKey'] = new Map();
    const owner: Ctx['owner'] = new Map();
    for (const r of rows) {
      byKey.set(locKey(r.name, r.state), r);
      for (const text of [r.name, ...r.aliases])
        owner.set(aliasKey(text), { id: r.id, name: r.name });
    }
    return { byKey, owner, seenLocation: new Map(), seenAlias: new Map() };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<LocationRow> {
    const c = new RowCheck<LocationRow>(rowNo, raw);
    const name = c.required('name', 100);
    const state = c.required('state', 60);
    const district = c.optional('district', 100);
    const pin = c.pin('pin');
    const lat = c.number('lat', 6, 38);
    const lng = c.number('lng', 68, 98);
    const aliases = cleanAliases(name, c.list('aliases')).aliases;

    let duplicateOf: ParsedRow['duplicateOf'];
    if (name && state) {
      const key = locKey(name, state);
      const earlier = firstSeen(ctx.seenLocation, key, rowNo);
      if (earlier !== undefined) c.fail('name', 'DUPLICATE_IN_FILE', { row: earlier });
      const existing = ctx.byKey.get(key);
      if (existing)
        duplicateOf = { id: existing.id, label: `${existing.name} (${existing.state})` };
      // the new spelling must not already be somebody else's alias
      const taken = ctx.owner.get(aliasKey(name));
      if (taken && taken.id !== existing?.id)
        c.fail('name', 'ALIAS_TAKEN', { alias: name, location: taken.name });
      aliases.forEach((a) => {
        const k = aliasKey(a);
        const other = ctx.owner.get(k);
        if (other && other.id !== existing?.id)
          c.fail('aliases', 'ALIAS_TAKEN', { alias: a, location: other.name });
        const earlierAlias = firstSeen(ctx.seenAlias, k, rowNo);
        if (earlierAlias !== undefined && earlierAlias !== rowNo)
          c.fail('aliases', 'DUPLICATE_IN_FILE', { row: earlierAlias });
      });
    }
    return c.result({ name, state, district, pin, lat, lng, aliases }, duplicateOf);
  },

  async commit(tx, ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const fresh: Prisma.LocationCreateManyInput[] = [];
    for (const r of rows) {
      const d = r.data as LocationRow;
      if (r.duplicateOf) {
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const existing = ctx.byKey.get(locKey(d.name, d.state));
        const before = await tx.location.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const merged = [...new Set([...(existing?.aliases ?? []), ...d.aliases])];
        const after = await tx.location.update({
          where: { id: r.duplicateOf.id },
          data: {
            district: d.district ?? undefined,
            pin: d.pin ?? undefined,
            lat: d.lat ?? undefined,
            lng: d.lng ?? undefined,
            aliases: merged,
          },
        });
        audit.push({ action: 'UPDATE', entity: 'Location', entityId: after.id, before, after });
        updated++;
        continue;
      }
      const id = newId();
      fresh.push({ id, ...d, createdBy: actorId });
      audit.push({ action: 'CREATE', entity: 'Location', entityId: id, after: { id, ...d } });
      created++;
    }
    if (fresh.length) await tx.location.createMany({ data: fresh });
    return { created, updated, skipped, audit };
  },
};
