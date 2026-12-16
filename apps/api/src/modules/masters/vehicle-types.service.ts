import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ListOptionsService } from './list-options.service';
import { findNearDuplicate, VehicleTypeShape } from './domain/vehicle-type';
import {
  CreateVehicleTypeDto,
  UpdateVehicleTypeDto,
  VehicleTypeListQueryDto,
} from './dto/masters.dto';

const shape = (v: {
  category: string;
  name: string;
  lengthFt: Prisma.Decimal | number | null;
  body: string | null;
  axle: string | null;
  capacityT: Prisma.Decimal | number | null;
  widthFt?: Prisma.Decimal | number | null;
  heightFt?: Prisma.Decimal | number | null;
}): VehicleTypeShape & { id?: string } => ({
  category: v.category,
  name: v.name,
  lengthFt: v.lengthFt === null ? null : Number(v.lengthFt),
  body: v.body,
  axle: v.axle,
  capacityT: v.capacityT === null ? null : Number(v.capacityT),
  widthFt: v.widthFt == null ? null : Number(v.widthFt),
  heightFt: v.heightFt == null ? null : Number(v.heightFt),
});

@Injectable()
export class VehicleTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly options: ListOptionsService,
  ) {}

  async list(q: VehicleTypeListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.VehicleTypeWhereInput = {
      ...(q.category ? { category: q.category } : {}),
      ...(q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {}),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
    };
    const orderBy = parseSort(
      q.sort,
      ['name', 'category', 'lengthFt', 'widthFt', 'heightFt', 'cargoClass', 'createdAt'],
      [{ category: 'asc' }, { lengthFt: 'asc' }, { name: 'asc' }],
    );
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vehicleType.findMany({ where, orderBy, ...toSkipTake(q) }),
      this.prisma.vehicleType.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async get(id: string) {
    const row = await this.prisma.vehicleType.findUnique({ where: { id } });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  /** Throws DUPLICATE for the same name key (category-wide) and SIMILAR_EXISTS unless confirmed. */
  private async assertNotDuplicate(
    candidate: VehicleTypeShape,
    exceptId: string | undefined,
    confirm?: boolean,
  ) {
    const rows = await this.prisma.vehicleType.findMany({
      where: {
        category: candidate.category,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    const existing = rows.map((r) => ({ ...shape(r), id: r.id }));
    const hit = findNearDuplicate(candidate, existing);
    if (!hit) return;
    const exactName = hit.match.name.trim().toLowerCase() === candidate.name.trim().toLowerCase();
    if (exactName || hit.reason === 'SPEC')
      throw new AppException(
        'DUPLICATE',
        { existing: hit.match.name, id: hit.match.id },
        {
          errors: [{ field: 'name', code: 'UNIQUE' }],
        },
      );
    if (!confirm)
      throw new AppException('SIMILAR_EXISTS', { existing: hit.match.name, id: hit.match.id });
  }

  async create(dto: CreateVehicleTypeDto, user: AuthUser) {
    await this.options.assertCode('VEHICLE_CATEGORY', dto.category, 'category');
    await this.assertNotDuplicate(
      shape({
        ...dto,
        lengthFt: dto.lengthFt ?? null,
        body: dto.body ?? null,
        axle: dto.axle ?? null,
        capacityT: dto.capacityT ?? null,
        widthFt: dto.widthFt ?? null,
        heightFt: dto.heightFt ?? null,
      }),
      undefined,
      dto.confirmSimilar,
    );
    const { confirmSimilar: _c, ...data } = dto;
    return this.prisma.audited.vehicleType.create({ data: { ...data, createdBy: user.id } });
  }

  async update(id: string, dto: UpdateVehicleTypeDto) {
    const cur = await this.get(id);
    const merged = shape({
      category: cur.category,
      name: dto.name ?? cur.name,
      lengthFt: dto.lengthFt !== undefined ? dto.lengthFt : cur.lengthFt,
      body: dto.body !== undefined ? dto.body : cur.body,
      axle: dto.axle !== undefined ? dto.axle : cur.axle,
      capacityT: dto.capacityT !== undefined ? dto.capacityT : cur.capacityT,
      widthFt: dto.widthFt !== undefined ? dto.widthFt : cur.widthFt,
      heightFt: dto.heightFt !== undefined ? dto.heightFt : cur.heightFt,
    });
    if (
      dto.name ||
      dto.lengthFt !== undefined ||
      dto.body !== undefined ||
      dto.axle !== undefined ||
      dto.capacityT !== undefined ||
      dto.widthFt !== undefined ||
      dto.heightFt !== undefined
    )
      await this.assertNotDuplicate(merged, id, dto.confirmSimilar);
    const { confirmSimilar: _c, ...data } = dto;
    // deactivating keeps existing vendor mappings; the type just stops being selectable for new records
    return this.prisma.audited.vehicleType.update({ where: { id }, data });
  }
}
