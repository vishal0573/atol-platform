import { Injectable } from '@nestjs/common';
import { BlacklistEntityType } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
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
        // a scheduled entry blocks from its effective time even if the activation job has not run yet
        OR: [{ active: true }, { status: 'APPROVED_SCHEDULED' }],
        effectiveFrom: { lte: at },
        AND: [{ OR: [{ until: null }, { until: { gt: at } }] }],
      },
      select: { entityId: true },
    });
    return new Set(rows.map((r) => r.entityId));
  }

  /**
   * The one guard every entry point calls (allocation confirm, quote accept / confirm, assisted entry): throws
   * `VENDOR_BLACKLISTED` (403), `VEHICLE_BLACKLISTED` or `DRIVER_BLACKLISTED` (422) with the entry id and reason code.
   * Each entity works on its own (a blocked truck does not block its broker), except that a blocked OWNER blocks every
   * vehicle he owns (US-M11-04). `null` / `undefined` ids are ignored.
   */
  async assertNotBlacklisted(
    input: { vendorId?: string | null; vehicleId?: string | null; driverId?: string | null },
    at: Date = new Date(),
  ): Promise<void> {
    if (input.vendorId) {
      const hit = await this.firstEntry(['VENDOR', 'OWNER'], input.vendorId, at);
      if (hit) throw new AppException('VENDOR_BLACKLISTED', hit);
    }
    if (input.vehicleId) {
      const hit = await this.firstEntry(['VEHICLE'], input.vehicleId, at);
      if (hit) throw new AppException('VEHICLE_BLACKLISTED', hit);
      const v = await this.prisma.vehicle.findUnique({
        where: { id: input.vehicleId },
        select: { regNo: true, ownerVendorId: true },
      });
      if (v?.ownerVendorId) {
        const owner = await this.firstEntry(['VENDOR', 'OWNER'], v.ownerVendorId, at);
        if (owner)
          throw new AppException('VEHICLE_BLACKLISTED', {
            ...owner,
            vehicle: v.regNo,
            owner: true,
          });
      }
    }
    if (input.driverId) {
      const hit = await this.firstEntry(['DRIVER'], input.driverId, at);
      if (hit) throw new AppException('DRIVER_BLACKLISTED', hit);
    }
  }

  private async firstEntry(types: BlacklistEntityType[], id: string, at: Date) {
    const e = await this.prisma.blacklistEntry.findFirst({
      where: {
        entityType: { in: types },
        entityId: id,
        OR: [{ active: true }, { status: 'APPROVED_SCHEDULED' }],
        effectiveFrom: { lte: at },
        AND: [{ OR: [{ until: null }, { until: { gt: at } }] }],
      },
      select: { id: true, reason: { select: { code: true } } },
    });
    return e ? { entryId: e.id, reason: e.reason.code } : null;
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
