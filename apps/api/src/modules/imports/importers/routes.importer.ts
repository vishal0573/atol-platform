import { PrismaService } from '../../../common/prisma/prisma.service';
import { LocationDirectory } from '../../masters/domain/aliases';
import { MAX_STOPS } from '../../masters/routes.service';
import { AuditItem, CommitResult, Importer, ParsedRow } from '../import.types';
import { firstSeen, newId, resolveLocation, RowCheck } from './helpers';

export interface RouteRow {
  originId: string;
  destinationId: string;
  stopIds: string[];
  distanceKm?: number;
  createReturn: boolean;
  transitDays?: number;
  notifyReturnVendors?: boolean;
}

interface Ctx {
  dir: LocationDirectory;
  existing: Map<string, string>; // origin|dest -> route id
  seen: Map<string, number>;
}

export const routesImporter: Importer<RouteRow, Ctx> = {
  type: 'routes',
  batchType: 'ROUTES',
  permission: 'masters.manage',
  loadOrder: 6,
  columns: [
    { key: 'origin', required: true, example: 'Mumbai' },
    { key: 'origin_state', required: false, example: 'Maharashtra' },
    { key: 'destination', required: true, example: 'Delhi' },
    { key: 'destination_state', required: false, example: 'Delhi' },
    { key: 'stops', required: false, example: 'Ahmedabad; Jaipur' },
    { key: 'distance_km', required: false, example: '1400' },
    { key: 'create_return', required: false, example: 'yes', allowed: ['yes', 'no'] },
    { key: 'transit_days', required: false, example: '2' },
    { key: 'notify_return_vendors', required: false, example: 'yes', allowed: ['yes', 'no'] },
  ],
  prerequisites: [
    {
      missing: 'locations',
      satisfied: async (p) => (await p.location.count({ where: { isActive: true } })) > 0,
    },
  ],

  async prepare(prisma: PrismaService): Promise<Ctx> {
    const [locs, routes] = await Promise.all([
      prisma.location.findMany({
        select: { id: true, name: true, state: true, aliases: true, isActive: true },
      }),
      prisma.route.findMany({ select: { id: true, originId: true, destinationId: true } }),
    ]);
    return {
      dir: new LocationDirectory(locs),
      existing: new Map(routes.map((r) => [`${r.originId}|${r.destinationId}`, r.id])),
      seen: new Map(),
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<RouteRow> {
    const c = new RowCheck<RouteRow>(rowNo, raw);
    const origin = resolveLocation(c, ctx.dir, 'origin', 'origin_state');
    const dest = resolveLocation(c, ctx.dir, 'destination', 'destination_state');
    if (!c.get('origin')) c.fail('origin', 'REQUIRED');
    if (!c.get('destination')) c.fail('destination', 'REQUIRED');
    const distanceKm = c.number('distance_km', 0, 6000);
    let transitDays = c.number('transit_days', 0, 30);
    if (transitDays !== undefined && !Number.isInteger(transitDays)) {
      c.fail('transit_days', 'INVALID_NUMBER');
      transitDays = undefined;
    }
    const notifyReturnVendors = c.get('notify_return_vendors')
      ? c.yesNo('notify_return_vendors')
      : undefined;

    const stopNames = c.list('stops');
    if (stopNames.length > MAX_STOPS) c.fail('stops', 'MAX_LENGTH', { max: MAX_STOPS });
    const stopIds: string[] = [];
    for (const s of stopNames.slice(0, MAX_STOPS)) {
      const hits = ctx.dir.resolve(s);
      if (hits.length !== 1)
        c.fail('stops', hits.length ? 'LOCATION_AMBIGUOUS' : 'LOCATION_NOT_FOUND', {
          value: s,
          states: hits.map((h) => h.state).join(', '),
        });
      else stopIds.push((hits[0] as (typeof hits)[number]).id);
    }

    let duplicateOf: ParsedRow['duplicateOf'];
    if (origin && dest) {
      if (origin.id === dest.id) c.fail('destination', 'SAME_VALUE', { other: 'origin' });
      if (
        new Set(stopIds).size !== stopIds.length ||
        stopIds.includes(origin.id) ||
        stopIds.includes(dest.id)
      )
        c.fail('stops', 'DUPLICATE_IN_FILE', { row: rowNo });
      const key = `${origin.id}|${dest.id}`;
      const earlier = firstSeen(ctx.seen, key, rowNo);
      if (earlier !== undefined) c.fail('destination', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.existing.get(key);
      if (hit) duplicateOf = { id: hit, label: `${origin.name} - ${dest.name}` };
    }
    return c.result(
      origin && dest
        ? {
            originId: origin.id,
            destinationId: dest.id,
            stopIds,
            distanceKm,
            createReturn: c.yesNo('create_return'),
            transitDays,
            notifyReturnVendors,
          }
        : undefined,
      duplicateOf,
    );
  },

  async commit(tx, ctx, rows, { onDuplicate, actorId }): Promise<CommitResult> {
    const audit: AuditItem[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const known = new Map(ctx.existing);
    for (const r of rows) {
      const d = r.data as RouteRow;
      if (r.duplicateOf) {
        if (onDuplicate === 'skip') {
          skipped++;
          continue;
        }
        const before = await tx.route.findUniqueOrThrow({ where: { id: r.duplicateOf.id } });
        const after = await tx.route.update({
          where: { id: r.duplicateOf.id },
          data: {
            ...(d.distanceKm !== undefined
              ? {
                  distanceKm: d.distanceKm,
                  distanceSource: 'MANUAL',
                  distanceFetchedAt: new Date(),
                }
              : {}),
            ...(d.transitDays !== undefined ? { transitDays: d.transitDays } : {}),
            ...(d.notifyReturnVendors !== undefined
              ? { notifyReturnVendors: d.notifyReturnVendors }
              : {}),
          },
        });
        audit.push({ action: 'UPDATE', entity: 'Route', entityId: after.id, before, after });
        updated++;
        continue;
      }
      if (known.has(`${d.originId}|${d.destinationId}`)) {
        // created earlier in this file as another row's return route
        skipped++;
        continue;
      }
      const id = newId();
      const manual =
        d.distanceKm !== undefined ? { distanceKm: d.distanceKm, distanceSource: 'MANUAL' } : {};
      await tx.route.create({
        data: {
          id,
          originId: d.originId,
          destinationId: d.destinationId,
          createdBy: actorId,
          ...manual,
          ...(d.transitDays !== undefined ? { transitDays: d.transitDays } : {}),
          ...(d.notifyReturnVendors !== undefined
            ? { notifyReturnVendors: d.notifyReturnVendors }
            : {}),
          routeStops: {
            create: d.stopIds.map((locationId, i) => ({
              locationId,
              seq: i + 1,
              createdBy: actorId,
            })),
          },
        },
      });
      known.set(`${d.originId}|${d.destinationId}`, id);
      audit.push({ action: 'CREATE', entity: 'Route', entityId: id, after: { id, ...d } });
      created++;
      if (d.createReturn) {
        const backKey = `${d.destinationId}|${d.originId}`;
        let backId = known.get(backKey);
        if (!backId) {
          backId = newId();
          await tx.route.create({
            data: {
              id: backId,
              originId: d.destinationId,
              destinationId: d.originId,
              createdBy: actorId,
              routeStops: {
                create: [...d.stopIds]
                  .reverse()
                  .map((locationId, i) => ({ locationId, seq: i + 1, createdBy: actorId })),
              },
            },
          });
          known.set(backKey, backId);
          audit.push({
            action: 'CREATE',
            entity: 'Route',
            entityId: backId,
            after: { id: backId, originId: d.destinationId, destinationId: d.originId },
          });
          created++;
        }
        await tx.route.update({ where: { id }, data: { returnRouteId: backId } });
        await tx.route.update({ where: { id: backId }, data: { returnRouteId: id } });
      }
    }
    return { created, updated, skipped, audit };
  },
};
