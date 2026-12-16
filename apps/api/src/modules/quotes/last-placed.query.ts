import type { LoadType, Prisma } from '@prisma/client';
import type { PrismaService } from '../../common/prisma/prisma.service';
import { OLD_DATA_MONTHS, istMonthsAgo } from '../rates/domain/benchmark';
import type { LastPlacedRate } from './domain/last-placed';

export interface LastPlacedKey {
  routeId: string;
  vehicleTypeId: string;
  loadType: LoadType;
}

export const lastPlacedKey = (k: LastPlacedKey): string =>
  `${k.routeId}:${k.vehicleTypeId}:${k.loadType}`;

type Db = PrismaService | Prisma.TransactionClient;

/**
 * The most recent placed (non-internal) rate of the last 12 months per route + vehicle type + load type. One indexed read per distinct key
 * (`rate_history (route_id, vehicle_type_id, placed_at desc)`), run together; never one per quote.
 */
export async function lastPlacedMany(
  db: Db,
  keys: readonly LastPlacedKey[],
  now: Date = new Date(),
): Promise<Map<string, LastPlacedRate>> {
  // a rate older than the benchmark's "old data" line is no reference for today's market (ponytail review)
  const since = istMonthsAgo(now, OLD_DATA_MONTHS);
  const unique = new Map(keys.map((k) => [lastPlacedKey(k), k]));
  const rows = await Promise.all(
    [...unique.entries()].map(async ([key, k]) => {
      const r = await db.rateHistory.findFirst({
        where: {
          routeId: k.routeId,
          vehicleTypeId: k.vehicleTypeId,
          loadType: k.loadType,
          isInternal: false,
          placedAt: { gte: since, lte: now },
        },
        orderBy: { placedAt: 'desc' },
        select: { ratePaise: true, placedAt: true },
      });
      return [key, r] as const;
    }),
  );
  const out = new Map<string, LastPlacedRate>();
  for (const [key, r] of rows) {
    if (r) out.set(key, { ratePaise: Number(r.ratePaise), placedAt: r.placedAt });
  }
  return out;
}
