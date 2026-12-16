import { addMonths } from 'date-fns';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeMobile } from '../../common/validation/indian-formats';
import { istDay } from '../analytics/domain/period';
import { LocationDirectory } from '../masters/domain/aliases';
import { normalizeVehicleName } from '../masters/domain/vehicle-type';
import { CommitResult, Importer, ParsedRow } from '../imports/import.types';
import { RowCheck, newId } from '../imports/importers/helpers';

const LOAD_TYPES = ['FTL', 'PART_LOAD'] as const;

/** How far back imported history may reach (ATOL-633: 12 to 24 months). */
export const RATE_IMPORT_MONTHS = 24;

export interface RateImportRow {
  routeId: string;
  vehicleTypeId: string;
  vendorId: string | null;
  branchId: string;
  placedAt: Date;
  day: string;
  ratePaise: number;
  qty: number;
  loadType: 'FTL' | 'PART_LOAD';
}

interface Ctx {
  dir: LocationDirectory;
  routes: Map<string, string>;
  vehicleTypes: Map<string, string[]>;
  branches: Map<string, string>;
  vendors: Map<string, string[]>;
  existing: Map<string, string>;
  earliest: string;
  today: string;
}

const key = (r: {
  routeId: string;
  vehicleTypeId: string;
  vendorId: string | null;
  day: string;
  ratePaise: number;
  loadType: string;
}): string =>
  `${r.routeId}|${r.vehicleTypeId}|${r.vendorId ?? ''}|${r.day}|${r.ratePaise}|${r.loadType}`;

/** `2026-03-14`, `14-03-2026` or `14/03/2026` to `2026-03-14`; undefined when it is not a real calendar day. */
export function parseHistoryDay(text: string): string | undefined {
  const t = text.trim().slice(0, 10);
  let y = '';
  let m = '';
  let d = '';
  const iso1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(t);
  if (iso1) [y, m, d] = [iso1[1] ?? '', iso1[2] ?? '', iso1[3] ?? ''];
  else if (dmy) [d, m, y] = [dmy[1] ?? '', dmy[2] ?? '', dmy[3] ?? ''];
  else return undefined;
  const iso = `${y}-${m}-${d}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso
    ? undefined
    : iso;
}

const nameKey = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Historical rate importer (ATOL-633): one row per completed trip of the last 24 months from the legacy sheets. Route
 * and vehicle type must resolve (a row that cannot is an error and is listed with the unresolved value), a vendor that
 * cannot be resolved is a warning: the rate still feeds route benchmarks and analysis, only vendor statistics miss it.
 * Rows are written to `rate_history` flagged `is_imported`, so benchmarks, the finder and analysis read them.
 */
export const ratesImporter: Importer<RateImportRow, Ctx> = {
  type: 'rates',
  batchType: 'RATES',
  permission: 'rates.import',
  loadOrder: 30,
  columns: [
    { key: 'date', required: true, example: '2026-03-14' },
    { key: 'origin', required: true, example: 'Mumbai' },
    { key: 'origin_state', required: false, example: 'Maharashtra' },
    { key: 'destination', required: true, example: 'Delhi' },
    { key: 'destination_state', required: false, example: 'Delhi' },
    { key: 'vehicle_type', required: true, example: '32 ft MXL' },
    { key: 'vendor', required: false, example: 'SV-BRK-1' },
    { key: 'branch', required: true, example: 'MUM' },
    { key: 'rate_rupees', required: true, example: '62000' },
    { key: 'qty', required: false, example: '1' },
    { key: 'load_type', required: false, example: 'FTL', allowed: LOAD_TYPES },
  ],
  prerequisites: [
    {
      missing: 'routes',
      satisfied: async (p) => (await p.route.count({ where: { isActive: true } })) > 0,
    },
    {
      missing: 'vehicle-types',
      satisfied: async (p) => (await p.vehicleType.count({ where: { isActive: true } })) > 0,
    },
  ],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const today = istDay(new Date());
    const earliest = istDay(addMonths(new Date(), -RATE_IMPORT_MONTHS));
    const [locs, routes, vts, branches, vendors, existing] = await Promise.all([
      prisma.location.findMany({
        select: { id: true, name: true, state: true, aliases: true, isActive: true },
      }),
      prisma.route.findMany({ select: { id: true, originId: true, destinationId: true } }),
      prisma.vehicleType.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
      prisma.branch.findMany({ select: { id: true, code: true, name: true } }),
      prisma.vendor.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          code: true,
          firm: true,
          vendorContacts: { select: { mobile: true } },
        },
      }),
      prisma.rateHistory.findMany({
        where: { isImported: true },
        select: {
          routeId: true,
          vehicleTypeId: true,
          vendorId: true,
          placedAt: true,
          ratePaise: true,
          loadType: true,
        },
      }),
    ]);
    const vtMap = new Map<string, string[]>();
    for (const v of vts) {
      const k = normalizeVehicleName(v.name);
      vtMap.set(k, [...(vtMap.get(k) ?? []), v.id]);
    }
    const vendorMap = new Map<string, string[]>();
    const addVendor = (k: string | undefined, id: string) => {
      if (!k) return;
      const list = vendorMap.get(k) ?? [];
      if (!list.includes(id)) vendorMap.set(k, [...list, id]);
    };
    for (const v of vendors) {
      addVendor(v.code?.toLowerCase(), v.id);
      addVendor(nameKey(v.firm), v.id);
      for (const c of v.vendorContacts) addVendor(normalizeMobile(c.mobile) ?? undefined, v.id);
    }
    const branchMap = new Map<string, string>();
    for (const b of branches) {
      branchMap.set(nameKey(b.code), b.id);
      branchMap.set(nameKey(b.name), b.id);
    }
    return {
      dir: new LocationDirectory(locs),
      routes: new Map(routes.map((r) => [`${r.originId}|${r.destinationId}`, r.id])),
      vehicleTypes: vtMap,
      branches: branchMap,
      vendors: vendorMap,
      existing: new Map(
        existing.map((e) => [
          key({
            routeId: e.routeId,
            vehicleTypeId: e.vehicleTypeId,
            vendorId: e.vendorId,
            day: istDay(e.placedAt),
            ratePaise: Number(e.ratePaise),
            loadType: e.loadType,
          }),
          'existing',
        ]),
      ),
      earliest,
      today,
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<RateImportRow> {
    const c = new RowCheck<RateImportRow>(rowNo, raw);
    const dateText = c.required('date', 20);
    const day = dateText ? parseHistoryDay(dateText) : undefined;
    if (dateText && !day) c.fail('date', 'INVALID_FORMAT');
    else if (day && (day < ctx.earliest || day > ctx.today))
      c.fail('date', 'DATE_OUT_OF_RANGE', { months: RATE_IMPORT_MONTHS });

    const place = (col: string, stateCol: string) => {
      const text = c.get(col);
      if (!text) {
        c.fail(col, 'REQUIRED');
        return undefined;
      }
      const hits = ctx.dir.resolve(text, c.get(stateCol) || undefined);
      if (hits.length !== 1) {
        c.fail(col, hits.length ? 'LOCATION_AMBIGUOUS' : 'LOCATION_NOT_FOUND', {
          value: text,
          states: hits.map((h) => h.state).join(', '),
        });
        return undefined;
      }
      return hits[0];
    };
    const o = place('origin', 'origin_state');
    const d = place('destination', 'destination_state');
    let routeId: string | undefined;
    if (o && d) {
      routeId = ctx.routes.get(`${o.id}|${d.id}`);
      if (!routeId)
        c.fail('destination', 'ROUTE_NOT_FOUND', { origin: o.name, destination: d.name });
    }

    const vtText = c.required('vehicle_type', 60);
    let vehicleTypeId: string | undefined;
    if (vtText) {
      const hits = ctx.vehicleTypes.get(normalizeVehicleName(vtText)) ?? [];
      if (hits.length === 1) vehicleTypeId = hits[0];
      else c.fail('vehicle_type', 'VEHICLE_TYPE_NOT_FOUND', { value: vtText });
    }

    const branchText = c.required('branch', 80);
    const branchId = branchText ? ctx.branches.get(nameKey(branchText)) : undefined;
    if (branchText && !branchId) c.fail('branch', 'BRANCH_NOT_FOUND', { value: branchText });

    let vendorId: string | null = null;
    const vendorText = c.optional('vendor', 150);
    if (vendorText) {
      const k = normalizeMobile(vendorText) ?? nameKey(vendorText);
      const hits = ctx.vendors.get(k) ?? ctx.vendors.get(nameKey(vendorText)) ?? [];
      if (hits.length === 1) vendorId = hits[0] as string;
      else c.warn('vendor', 'VENDOR_NOT_FOUND', { value: vendorText });
    }

    const rupees = c.number('rate_rupees', 1, 1_000_000_000);
    if (!c.get('rate_rupees')) c.fail('rate_rupees', 'REQUIRED');
    const qty = c.number('qty', 1, 1000) ?? 1;
    const loadType = c.oneOf('load_type', LOAD_TYPES, false) ?? 'FTL';

    if (!day || !routeId || !vehicleTypeId || !branchId || rupees === undefined)
      return c.result(undefined);
    const ratePaise = Math.round(rupees * 100);
    const row: RateImportRow = {
      routeId,
      vehicleTypeId,
      vendorId,
      branchId,
      placedAt: new Date(`${day}T06:30:00Z`),
      day,
      ratePaise,
      qty: Math.round(qty),
      loadType,
    };
    const dup = ctx.existing.has(key(row));
    return c.result(row, dup ? { id: 'existing', label: `${day} ${rupees}` } : undefined);
  },

  async commit(tx, _ctx, rows, { onDuplicate, batchId }): Promise<CommitResult> {
    // an exact repeat of an imported row is never written twice, so the update choice behaves like skip
    const fresh = rows.filter((r) => !r.duplicateOf).map((r) => r.data as RateImportRow);
    for (let i = 0; i < fresh.length; i += 1000) {
      await tx.rateHistory.createMany({
        data: fresh.slice(i, i + 1000).map((r) => ({
          id: newId(),
          placedAt: r.placedAt,
          placementId: null,
          routeId: r.routeId,
          vehicleTypeId: r.vehicleTypeId,
          vendorId: r.vendorId,
          branchId: r.branchId,
          ratePaise: BigInt(r.ratePaise),
          qty: r.qty,
          loadType: r.loadType,
          sourceVehicle: 'BROKER' as const,
          isInternal: false,
          isImported: true,
          importBatchId: batchId ?? null,
        })),
      });
    }
    void onDuplicate;
    return {
      created: fresh.length,
      updated: 0,
      skipped: rows.length - fresh.length,
      audit: batchId
        ? [
            {
              action: 'CREATE',
              entity: 'RateHistoryImport',
              entityId: batchId,
              after: { rows: fresh.length, skippedDuplicates: rows.length - fresh.length },
            },
          ]
        : [],
    };
  },
};
