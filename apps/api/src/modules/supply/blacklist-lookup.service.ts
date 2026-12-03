import { Injectable } from '@nestjs/common';
import { BlacklistEntityType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * The blacklist hook (ATOL-304; lifecycle itself is M11). An entity is blocked while a blacklist / suspension entry is
 * `active`, has started (`effectiveFrom <= at`) and has not run out (`until` null or in the future). A pending
 * reinstatement request stays blocked because `active` is only cleared on reinstatement (product 04 section 1.9).
 */
@Injectable()
export class BlacklistLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ids (among `ids`) with an active entry of any of `types`. */
  async blockedIds(
    types: BlacklistEntityType[],
    ids: string[],
    at: Date = new Date(),
  ): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const rows = await this.prisma.blacklistEntry.findMany({
      where: {
        entityType: { in: types },
        entityId: { in: ids },
        active: true,
        effectiveFrom: { lte: at },
        OR: [{ until: null }, { until: { gt: at } }],
      },
      select: { entityId: true },
    });
    return new Set(rows.map((r) => r.entityId));
  }

  /** A vendor may be recorded as VENDOR (broker) or OWNER; either blocks it. */
  vendorsBlocked(ids: string[], at?: Date): Promise<Set<string>> {
    return this.blockedIds(['VENDOR', 'OWNER'], ids, at);
  }

  vehiclesBlocked(ids: string[], at?: Date): Promise<Set<string>> {
    return this.blockedIds(['VEHICLE'], ids, at);
  }

  async isVehicleBlocked(id: string): Promise<boolean> {
    return (await this.vehiclesBlocked([id])).has(id);
  }
}
