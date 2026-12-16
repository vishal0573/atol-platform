import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { vehicleTypeKey } from '../../masters/domain/vehicle-type';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, RowCheck } from './helpers';

const CATEGORIES = ['CONTAINER', 'OPEN', 'TRAILER', 'TANKER'] as const;
const CARGO_CLASSES = ['STANDARD', 'ODC', 'OVERWEIGHT'] as const;

export interface VehicleTypeRow {
  category: string;
  name: string;
  lengthFt?: number;
  body?: string;
  axle?: string;
  capacityT?: number;
  widthFt?: number;
  heightFt?: number;
  cargoClass?: (typeof CARGO_CLASSES)[number];
}

interface Ctx {
  /** Active codes of the VEHICLE_CATEGORY option list (admin-managed). */
  categories?: readonly string[];
  existing: Map<string, { id: string; name: string }>;
  seen: Map<string, number>;
}

export const vehicleTypesImporter: Importer<VehicleTypeRow, Ctx> = {
  type: 'vehicle-types',
  batchType: 'VEHICLE_TYPES',
  permission: 'masters.manage',
  loadOrder: 7,
  columns: [
    { key: 'category', required: true, example: 'CONTAINER', allowed: CATEGORIES },
    { key: 'name', required: true, example: '32ft SXL' },
    { key: 'length_ft', required: false, example: '32' },
    { key: 'body', required: false, example: 'Closed' },
    { key: 'axle', required: false, example: 'Multi-axle' },
    { key: 'capacity_t', required: false, example: '7' },
    { key: 'width_ft', required: false, example: '8' },
    { key: 'height_ft', required: false, example: '8' },
    {
      key: 'cargo_class',
      required: false,
      example: 'STANDARD',
      allowed: CARGO_CLASSES,
    },
  ],
  prerequisites: [],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const rows = await prisma.vehicleType.findMany({
      select: { id: true, category: true, name: true },
    });
    const cats = await prisma.listOption.findMany({
      where: { listKey: 'VEHICLE_CATEGORY', isActive: true },
      select: { code: true },
    });
    return {
      categories: cats.length ? cats.map((c) => c.code) : CATEGORIES,
      existing: new Map(rows.map((r) => [vehicleTypeKey(r), { id: r.id, name: r.name }])),
      seen: new Map(),
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<VehicleTypeRow> {
    const c = new RowCheck<VehicleTypeRow>(rowNo, raw);
    const category = c.oneOf('category', ctx.categories ?? CATEGORIES);
    const name = c.required('name', 60);
    const lengthFt = c.number('length_ft', 1, 80);
    const capacityT = c.number('capacity_t', 0.5, 200);
    const widthFt = c.number('width_ft', 1, 99.9);
    const heightFt = c.number('height_ft', 1, 99.9);
    const cargoClass = c.oneOf('cargo_class', CARGO_CLASSES, false);
    const body = c.optional('body', 40);
    const axle = c.optional('axle', 20);
    let duplicateOf: ParsedRow['duplicateOf'];
    if (category && name) {
      const key = vehicleTypeKey({ category, name });
      const earlier = firstSeen(ctx.seen, key, rowNo);
      if (earlier !== undefined) c.fail('name', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.existing.get(key);
      if (hit) duplicateOf = { id: hit.id, label: hit.name };
    }
    return c.result(
      category
        ? { category, name, lengthFt, body, axle, capacityT, widthFt, heightFt, cargoClass }
        : undefined,
      duplicateOf,
    );
  },

  async commit(tx, _ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    const fresh: Prisma.VehicleTypeCreateManyInput[] = [];
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      const d = r.data as VehicleTypeRow;
      if (r.duplicateOf) {
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const before = await tx.vehicleType.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const after = await tx.vehicleType.update({
          where: { id: r.duplicateOf.id },
          data: {
            lengthFt: d.lengthFt,
            body: d.body,
            axle: d.axle,
            capacityT: d.capacityT,
            widthFt: d.widthFt,
            heightFt: d.heightFt,
            cargoClass: d.cargoClass,
          },
        });
        audit.push({ action: 'UPDATE', entity: 'VehicleType', entityId: after.id, before, after });
        updated++;
        continue;
      }
      const id = newId();
      fresh.push({ id, ...d, createdBy: actorId });
      audit.push({ action: 'CREATE', entity: 'VehicleType', entityId: id, after: { id, ...d } });
    }
    if (fresh.length) await tx.vehicleType.createMany({ data: fresh });
    return { created: fresh.length, updated, skipped, audit };
  },
};
