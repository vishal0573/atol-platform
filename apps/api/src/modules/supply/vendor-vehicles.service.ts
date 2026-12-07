import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PincodesService } from '../masters/pincodes.service';
import { BlacklistLookupService } from './blacklist-lookup.service';
import { SetVehicleAvailabilityDto, VendorVehicleListQueryDto } from './dto/vendor-vehicles.dto';

/** A vehicle may be declared free up to this long ahead, and a late (queued) request may start this long ago. */
const MAX_AHEAD_DAYS = 60;
const MAX_PAST_HOURS = 48;

const include = {
  vehicleType: { select: { id: true, category: true, name: true } },
  availability: true,
} satisfies Prisma.VehicleInclude;

/**
 * Partner app "My vehicles" (US-M21-04, M05): a vendor sees only the vehicles it owns, and says when and where each is
 * free, or that it is not. Another vendor's vehicle is a 404, exactly like an unknown id. Staff see the declaration in
 * the vehicle list and vendor detail (`availability`). Every change is an audit entry (`VehicleAvailability`).
 */
@Injectable()
export class VendorVehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blacklist: BlacklistLookupService,
    private readonly pins: PincodesService,
  ) {}

  private vendorOf(user: AuthUser): string {
    if (user.type !== 'VENDOR' || !user.vendorId) throw new AppException('FORBIDDEN');
    return user.vendorId;
  }

  async list(q: VendorVehicleListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const where: Prisma.VehicleWhereInput = {
      ownerVendorId: this.vendorOf(user),
      deletedAt: null,
      isActive: true,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vehicle.findMany({
        where,
        orderBy: [{ regNo: 'asc' }],
        ...toSkipTake(q),
        include,
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    const blocked = await this.blacklist.vehiclesBlocked(rows.map((r) => r.id));
    return toPage(
      rows.map((v) => this.present(v, blocked.has(v.id))),
      total,
      q,
    );
  }

  private present(v: Prisma.VehicleGetPayload<{ include: typeof include }>, blacklisted: boolean) {
    return {
      id: v.id,
      regNo: v.regNo,
      vehicleType: v.vehicleType,
      blacklisted,
      availability: v.availability
        ? {
            state: v.availability.state,
            availableFrom: v.availability.availableFrom,
            pin: v.availability.pin,
            placeName: v.availability.placeName,
            updatedAt: v.availability.updatedAt,
          }
        : null,
    };
  }

  async setAvailability(vehicleId: string, dto: SetVehicleAvailabilityDto, user: AuthUser) {
    const vendorId = this.vendorOf(user);
    const vehicle = await this.prisma.vehicle.findFirst({
      where: { id: vehicleId, ownerVendorId: vendorId, deletedAt: null, isActive: true },
      select: { id: true },
    });
    if (!vehicle) throw new AppException('NOT_FOUND');

    const now = new Date();
    let data: Prisma.VehicleAvailabilityUncheckedCreateInput;
    if (dto.available) {
      if (!dto.pin)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'pin', code: 'REQUIRED' }],
        });
      const from = dto.availableFrom ? new Date(dto.availableFrom) : now;
      if (
        from.getTime() < now.getTime() - MAX_PAST_HOURS * 3_600_000 ||
        from.getTime() > now.getTime() + MAX_AHEAD_DAYS * 86_400_000
      )
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'availableFrom', code: 'AVAILABLE_FROM_OUT_OF_RANGE' }],
        });
      await this.blacklist.assertNotBlacklisted({ vehicleId }); // the vehicle, or its owner, is blacklisted
      const place = await this.pins.lookup(dto.pin); // PIN_NOT_FOUND for an unknown PIN
      // The lookup is cached, so its location id can be stale: read the link we store from the table.
      const location = await this.prisma.location.findFirst({
        where: { pin: place.pin, isActive: true },
        select: { id: true },
      });
      data = {
        vehicleId,
        state: 'AVAILABLE',
        availableFrom: from,
        pin: place.pin,
        placeName: place.city,
        locationId: location?.id ?? null,
        updatedBy: user.id,
      };
    } else {
      data = {
        vehicleId,
        state: 'NOT_AVAILABLE',
        availableFrom: null,
        pin: null,
        placeName: null,
        locationId: null,
        updatedBy: user.id,
      };
    }
    const { vehicleId: _v, ...update } = data;
    await this.prisma.audited.vehicleAvailability.upsert({
      where: { vehicleId },
      create: data,
      update,
    });
    const row = await this.prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, include });
    return this.present(row, false);
  }
}
