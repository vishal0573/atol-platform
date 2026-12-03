import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateDesignationDto,
  DesignationListQueryDto,
  PutVerticalLevelsDto,
  UpdateDesignationDto,
  UpdateLevelDto,
} from './dto/org.dto';

/** Levels 1 (MD) and 2 (Director) can never be switched off (US-M01-06). */
export const LOCKED_RANKS: readonly number[] = [1, 2];

@Injectable()
export class LevelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listVerticals() {
    return this.prisma.vertical.findMany({ orderBy: { code: 'asc' } });
  }

  /** Levels with their per-vertical switches (US-M01-03 AC2). */
  async listLevels() {
    const levels = await this.prisma.level.findMany({
      orderBy: { rank: 'asc' },
      include: { verticalLevels: { include: { vertical: { select: { id: true, code: true } } } } },
    });
    return levels.map(({ verticalLevels, ...l }) => ({
      ...l,
      verticals: verticalLevels.map((vl) => ({
        verticalId: vl.verticalId,
        verticalCode: vl.vertical.code,
        isEnabled: vl.isEnabled,
        displayName: vl.displayName,
      })),
    }));
  }

  async renameLevel(id: string, dto: UpdateLevelDto) {
    const level = await this.prisma.level.findUnique({ where: { id } });
    if (!level) throw new AppException('NOT_FOUND');
    return this.prisma.audited.level.update({ where: { id }, data: { name: dto.name } });
  }

  listVerticalLevels(verticalId?: string) {
    return this.prisma.verticalLevel.findMany({
      where: verticalId ? { verticalId } : {},
      include: { level: { select: { rank: true, name: true } } },
      orderBy: [{ verticalId: 'asc' }, { level: { rank: 'asc' } }],
    });
  }

  /**
   * Switch levels on/off per vertical. Level 1 and 2 stay on; a level that still has active people in that
   * vertical must be emptied first. Switching off never deletes data (history keeps original levels).
   */
  async putVerticalLevels(dto: PutVerticalLevelsDto, user: AuthUser) {
    const levels = await this.prisma.level.findMany();
    const rankOf = new Map(levels.map((l) => [l.id, l.rank]));
    const verticals = new Set(
      (await this.prisma.vertical.findMany({ select: { id: true } })).map((v) => v.id),
    );

    const errors = dto.items.flatMap((it, i) => [
      ...(rankOf.has(it.levelId) ? [] : [{ field: `items[${i}].levelId`, code: 'REF_NOT_FOUND' }]),
      ...(verticals.has(it.verticalId)
        ? []
        : [{ field: `items[${i}].verticalId`, code: 'REF_NOT_FOUND' }]),
    ]);
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });

    for (const it of dto.items) {
      const rank = rankOf.get(it.levelId) as number;
      if (!it.isEnabled && LOCKED_RANKS.includes(rank)) throw new AppException('LEVEL_LOCKED');
      const current = await this.prisma.verticalLevel.findUnique({
        where: { verticalId_levelId: { verticalId: it.verticalId, levelId: it.levelId } },
      });
      if (!it.isEnabled && (current?.isEnabled ?? true)) {
        const count = await this.prisma.employee.count({
          where: {
            verticalId: it.verticalId,
            isActive: true,
            status: { notIn: ['EXITED', 'INACTIVE'] },
            designation: { levelId: it.levelId },
          },
        });
        if (count) throw new AppException('LEVEL_IN_USE', { count, rank });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const out = [];
      for (const it of dto.items) {
        const where = { verticalId_levelId: { verticalId: it.verticalId, levelId: it.levelId } };
        const before = await tx.verticalLevel.findUnique({ where });
        const row = await tx.verticalLevel.upsert({
          where,
          create: {
            verticalId: it.verticalId,
            levelId: it.levelId,
            isEnabled: it.isEnabled,
            displayName: it.displayName ?? null,
            createdBy: user.id,
          },
          update: {
            isEnabled: it.isEnabled,
            ...(it.displayName !== undefined ? { displayName: it.displayName } : {}),
          },
        });
        if (
          !before ||
          before.isEnabled !== row.isEnabled ||
          before.displayName !== row.displayName
        ) {
          await this.audit.record(
            {
              action: before ? 'UPDATE' : 'CREATE',
              entity: 'VerticalLevel',
              entityId: row.id,
              before,
              after: row,
            },
            tx,
          );
        }
        out.push(row);
      }
      return out;
    });
  }

  // ------------------------------------------------------------------ designations
  async listDesignations(q: DesignationListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.DesignationWhereInput = {
      ...(q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {}),
      ...(q.verticalId ? { verticalId: q.verticalId } : {}),
      ...(q.levelId ? { levelId: q.levelId } : {}),
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
    };
    const orderBy = parseSort(q.sort, ['name', 'createdAt'], [{ name: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.designation.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          level: { select: { id: true, rank: true, name: true } },
          vertical: { select: { id: true, code: true, name: true } },
          _count: { select: { employees: true } },
        },
      }),
      this.prisma.designation.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async getDesignation(id: string) {
    const row = await this.prisma.designation.findUnique({
      where: { id },
      include: {
        level: { select: { id: true, rank: true, name: true } },
        vertical: { select: { id: true, code: true, name: true } },
        _count: { select: { employees: true } },
      },
    });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  private async assertUniqueName(name: string, verticalId: string | null, exceptId?: string) {
    const dup = await this.prisma.designation.findFirst({
      where: {
        verticalId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (dup)
      throw new AppException('DUPLICATE', undefined, {
        errors: [{ field: 'name', code: 'UNIQUE' }],
      });
  }

  async createDesignation(dto: CreateDesignationDto, user: AuthUser) {
    const [level, vertical] = await Promise.all([
      this.prisma.level.findUnique({ where: { id: dto.levelId } }),
      this.prisma.vertical.findUnique({ where: { id: dto.verticalId } }),
    ]);
    const errors = [
      ...(level ? [] : [{ field: 'levelId', code: 'REF_NOT_FOUND' }]),
      ...(vertical ? [] : [{ field: 'verticalId', code: 'REF_NOT_FOUND' }]),
    ];
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });
    await this.assertUniqueName(dto.name, dto.verticalId);
    return this.prisma.audited.designation.create({ data: { ...dto, createdBy: user.id } });
  }

  async updateDesignation(id: string, dto: UpdateDesignationDto) {
    const current = await this.prisma.designation.findUnique({ where: { id } });
    if (!current) throw new AppException('NOT_FOUND');
    if (dto.name) await this.assertUniqueName(dto.name, current.verticalId, id);
    if (dto.levelId && dto.levelId !== current.levelId) {
      const level = await this.prisma.level.findUnique({ where: { id: dto.levelId } });
      if (!level)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'levelId', code: 'REF_NOT_FOUND' }],
        });
      const count = await this.prisma.employee.count({
        where: { designationId: id, isActive: true },
      });
      if (count && !dto.confirm)
        throw new AppException('CONFIRMATION_REQUIRED', { count, reason: 'REMAP_LEVEL' });
    }
    const { confirm: _confirm, ...data } = dto;
    return this.prisma.audited.designation.update({ where: { id }, data });
  }
}
