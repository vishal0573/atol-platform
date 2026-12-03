import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';

const CACHE_TTL_SEC = 3600;

export interface PinLookup {
  pin: string;
  city: string;
  district: string;
  state: string;
  locationId: string | null;
  lat: number | null;
  lng: number | null;
  offices: { officeName: string; lat: number | null; lng: number | null }[];
}

/** PIN -> city/district/state from the local India Post table, Redis-cached (ATOL-218, doc 03 s6.4). */
@Injectable()
export class PincodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async lookup(pin: string): Promise<PinLookup> {
    const key = `pin:${pin}`;
    try {
      const hit = await this.redis.cache.get(key);
      if (hit) return JSON.parse(hit) as PinLookup;
    } catch {
      /* cache is optional: fall through to the table */
    }
    const rows = await this.prisma.pincode.findMany({
      where: { pin },
      orderBy: { officeName: 'asc' },
    });
    if (!rows.length) throw new AppException('PIN_NOT_FOUND', { pin });

    const first = rows[0] as (typeof rows)[number];
    const location = await this.prisma.location.findFirst({
      where: { pin, isActive: true },
      select: { id: true, name: true },
    });
    const result: PinLookup = {
      pin,
      // India Post has no city field; the master location with this PIN wins, otherwise the district
      city: location?.name ?? first.district,
      district: first.district,
      state: first.state,
      locationId: location?.id ?? null,
      lat: first.lat === null ? null : Number(first.lat),
      lng: first.lng === null ? null : Number(first.lng),
      offices: rows.map((r) => ({
        officeName: r.officeName,
        lat: r.lat === null ? null : Number(r.lat),
        lng: r.lng === null ? null : Number(r.lng),
      })),
    };
    try {
      await this.redis.cache.set(key, JSON.stringify(result), 'EX', CACHE_TTL_SEC);
    } catch {
      /* ignore cache failures */
    }
    return result;
  }
}
