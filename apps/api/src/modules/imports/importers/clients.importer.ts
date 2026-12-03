import { Language } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { normalizeGstin, normalizeMobile } from '../../../common/validation/indian-formats';
import { aliasKey, LocationDirectory } from '../../masters/domain/aliases';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, resolveLocation, RowCheck } from './helpers';

export interface ClientRow {
  name: string;
  code?: string;
  gstin?: string;
  cityId?: string;
  accountOwnerId?: string;
  language: Language;
  contact?: { name: string; mobile?: string; email?: string };
}

interface Ctx {
  dir: LocationDirectory;
  byGstin: Map<string, { id: string; name: string }>;
  byCode: Map<string, { id: string; name: string }>;
  byNameCity: Map<string, { id: string; name: string }>;
  /** marketing employees by code / mobile / email */
  owners: Map<string, { id: string; name: string; marketing: boolean; active: boolean }>;
  seen: Map<string, number>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const clientsImporter: Importer<ClientRow, Ctx> = {
  type: 'clients',
  batchType: 'CLIENTS',
  permission: 'clients.manage',
  loadOrder: 13,
  columns: [
    { key: 'name', required: true, example: 'Reliance Retail Ltd' },
    { key: 'code', required: false, example: 'RELR' },
    { key: 'gstin', required: false, example: '27AAPFU0939F1ZV' },
    { key: 'city', required: false, example: 'Mumbai' },
    { key: 'city_state', required: false, example: 'Maharashtra' },
    { key: 'account_owner', required: false, example: 'EMP-0101' },
    { key: 'contact_name', required: false, example: 'Anita Shah' },
    { key: 'contact_mobile', required: false, example: '9820012345' },
    { key: 'contact_email', required: false, example: 'anita@example.com' },
    { key: 'language', required: false, example: 'EN', allowed: ['EN', 'HI'] },
  ],
  prerequisites: [],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const [locs, clients, emps] = await Promise.all([
      prisma.location.findMany({
        select: { id: true, name: true, state: true, aliases: true, isActive: true },
      }),
      prisma.client.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, code: true, gstin: true, cityId: true },
      }),
      prisma.employee.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          code: true,
          mobile: true,
          email: true,
          isActive: true,
          status: true,
          vertical: { select: { code: true } },
        },
      }),
    ]);
    const owners: Ctx['owners'] = new Map();
    for (const e of emps) {
      const v = {
        id: e.id,
        name: e.name,
        marketing: e.vertical.code === 'MARKETING',
        active: e.isActive && e.status !== 'EXITED' && e.status !== 'INACTIVE',
      };
      for (const k of [e.code, e.mobile, e.email]) if (k) owners.set(k.toLowerCase(), v);
    }
    return {
      dir: new LocationDirectory(locs),
      byGstin: new Map(clients.filter((c) => c.gstin).map((c) => [c.gstin as string, c])),
      byCode: new Map(
        clients.filter((c) => c.code).map((c) => [(c.code as string).toLowerCase(), c]),
      ),
      byNameCity: new Map(clients.map((c) => [`${aliasKey(c.name)}|${c.cityId ?? ''}`, c])),
      owners,
      seen: new Map(),
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<ClientRow> {
    const c = new RowCheck<ClientRow>(rowNo, raw);
    const name = c.required('name', 150);
    const code = c.optional('code', 20)?.toUpperCase();
    if (code && !/^[A-Z0-9_-]{2,20}$/.test(code)) c.fail('code', 'INVALID_FORMAT');

    let gstin: string | undefined;
    if (c.get('gstin')) {
      gstin = normalizeGstin(c.get('gstin')) ?? undefined;
      if (!gstin) c.fail('gstin', 'INVALID_GSTIN');
    }
    const city = c.get('city') ? resolveLocation(c, ctx.dir, 'city', 'city_state') : undefined;

    let accountOwnerId: string | undefined;
    if (c.get('account_owner')) {
      const key = c.get('account_owner');
      const owner = ctx.owners.get((normalizeMobile(key) ?? key).toLowerCase());
      if (!owner) c.fail('account_owner', 'OWNER_NOT_FOUND', { value: key });
      else if (!owner.active) c.fail('account_owner', 'OWNER_INACTIVE', { value: key });
      else if (!owner.marketing) c.fail('account_owner', 'OWNER_NOT_MARKETING', { value: key });
      else accountOwnerId = owner.id;
    }

    let contact: ClientRow['contact'];
    if (c.get('contact_name') || c.get('contact_mobile') || c.get('contact_email')) {
      const cName = c.get('contact_name');
      if (!cName) c.fail('contact_name', 'REQUIRED');
      const mobile = c.get('contact_mobile')
        ? (normalizeMobile(c.get('contact_mobile')) ?? undefined)
        : undefined;
      if (c.get('contact_mobile') && !mobile) c.fail('contact_mobile', 'INVALID_MOBILE');
      const email = c.get('contact_email').toLowerCase() || undefined;
      if (email && !EMAIL.test(email)) c.fail('contact_email', 'INVALID_FORMAT');
      contact = { name: cName, mobile, email };
    }
    const language = c.oneOf('language', ['EN', 'HI'] as const, false) ?? 'EN';

    // duplicates inside the file (later row is the error), then against existing clients
    for (const [key, col] of [
      [gstin ? `g:${gstin}` : '', 'gstin'],
      [code ? `c:${code}` : '', 'code'],
      [name ? `n:${aliasKey(name)}|${city?.id ?? ''}` : '', 'name'],
    ] as const) {
      if (!key) continue;
      const earlier = firstSeen(ctx.seen, key, rowNo);
      if (earlier !== undefined) c.fail(col, 'DUPLICATE_IN_FILE', { row: earlier });
    }
    const hit =
      (gstin && ctx.byGstin.get(gstin)) ||
      (code && ctx.byCode.get(code.toLowerCase())) ||
      (name ? ctx.byNameCity.get(`${aliasKey(name)}|${city?.id ?? ''}`) : undefined);
    return c.result(
      { name, code, gstin, cityId: city?.id, accountOwnerId, language, contact },
      hit ? { id: hit.id, label: hit.name } : undefined,
    );
  },

  async commit(tx, _ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      const d = r.data as ClientRow;
      if (r.duplicateOf) {
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const before = await tx.client.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const after = await tx.client.update({
          where: { id: r.duplicateOf.id },
          data: {
            cityId: d.cityId ?? undefined,
            accountOwnerId: d.accountOwnerId ?? undefined,
            gstin: d.gstin ?? undefined,
            code: d.code ?? undefined,
            defaultLanguage: d.language,
          },
        });
        audit.push({ action: 'UPDATE', entity: 'Client', entityId: after.id, before, after });
        updated++;
        continue;
      }
      const id = newId();
      await tx.client.create({
        data: {
          id,
          name: d.name,
          code: d.code,
          gstin: d.gstin,
          cityId: d.cityId,
          accountOwnerId: d.accountOwnerId,
          defaultLanguage: d.language,
          createdBy: actorId,
          clientContacts: d.contact
            ? { create: [{ ...d.contact, isPrimary: true, createdBy: actorId }] }
            : undefined,
        },
      });
      audit.push({ action: 'CREATE', entity: 'Client', entityId: id, after: { id, ...d } });
      created++;
    }
    return { created, updated, skipped, audit };
  },
};
