import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateReasonCodeDto,
  ReasonCodeListQueryDto,
  UpdateReasonCodeDto,
} from './dto/masters.dto';

@Injectable()
export class ReasonCodesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ReasonCodeListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.ReasonCodeWhereInput = {
      ...(q.type ? { type: q.type } : {}),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
      ...(q.q
        ? {
            OR: [
              { code: { contains: q.q, mode: 'insensitive' } },
              { label: { contains: q.q, mode: 'insensitive' } },
              { labelHi: { contains: q.q } },
            ],
          }
        : {}),
    };
    const orderBy = parseSort(
      q.sort,
      ['type', 'code', 'label', 'createdAt'],
      [{ type: 'asc' }, { label: 'asc' }],
    );
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.reasonCode.findMany({ where, orderBy, ...toSkipTake(q) }),
      this.prisma.reasonCode.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async get(id: string) {
    const r = await this.prisma.reasonCode.findUnique({ where: { id } });
    if (!r) throw new AppException('NOT_FOUND');
    return r;
  }

  async create(dto: CreateReasonCodeDto, user: AuthUser) {
    const dup = await this.prisma.reasonCode.findUnique({
      where: { type_code: { type: dto.type, code: dto.code } },
    });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { existing: dup.label, id: dup.id },
        { errors: [{ field: 'code', code: 'UNIQUE' }] },
      );
    return this.prisma.audited.reasonCode.create({ data: { ...dto, createdBy: user.id } });
  }

  /** A reason in use is deactivated, never deleted: history keeps it, new records cannot select it. */
  async update(id: string, dto: UpdateReasonCodeDto) {
    await this.get(id);
    return this.prisma.audited.reasonCode.update({ where: { id }, data: dto });
  }
}
