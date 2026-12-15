import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ListOption, Prisma } from '@prisma/client';
import { OPTION_LISTS, optionListDef, optionSeedRows, type OptionListDef } from '@atol/shared';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateListOptionDto,
  ListOptionListQueryDto,
  ReorderListOptionsDto,
  UpdateListOptionDto,
} from './dto/list-options.dto';
import type { LookupItem } from './lookups.service';

const CACHE_MS = 30_000;

const bad = (field: string, code: string, params?: Record<string, unknown>) =>
  new AppException('VALIDATION_FAILED', undefined, { errors: [{ field, code, params }] });

/**
 * Admin-managed option lists (D-114). The catalogue in `@atol/shared` says which lists exist and whether they
 * are fixed (enum-backed: relabel and reorder only) or open (add, relabel, reorder, hide). Missing catalogue rows
 * are seeded at startup and never overwrite an admin edit. Nothing is deleted: open values are hidden instead.
 */
@Injectable()
export class ListOptionsService implements OnModuleInit {
  private readonly log = new Logger(ListOptionsService.name);
  private cache = new Map<string, { at: number; rows: ListOption[] }>();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seed();
    } catch (e) {
      this.log.error(`Seeding option lists failed: ${(e as Error).message}`);
    }
  }

  /** Inserts catalogue rows that do not exist yet; existing rows (and admin edits) are untouched. */
  async seed(): Promise<number> {
    const res = await this.prisma.listOption.createMany({
      data: optionSeedRows(),
      skipDuplicates: true,
    });
    this.invalidate();
    return res.count;
  }

  invalidate(listKey?: string): void {
    if (listKey) this.cache.delete(listKey);
    else this.cache.clear();
  }

  // ------------------------------------------------------------------ reads used by validation and pickers
  /** All rows of a list (active and hidden), ordered. Falls back to the catalogue if the list was never seeded. */
  async rows(listKey: string): Promise<ListOption[]> {
    const hit = this.cache.get(listKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;
    let rows = await this.prisma.listOption.findMany({
      where: { listKey },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    if (rows.length === 0) {
      const def = optionListDef(listKey);
      if (def)
        rows = optionSeedRows()
          .filter((r) => r.listKey === listKey)
          .map((r, i) => this.virtual(r, i));
    }
    this.cache.set(listKey, { at: Date.now(), rows });
    return rows;
  }

  private virtual(r: ReturnType<typeof optionSeedRows>[number], i: number): ListOption {
    const now = new Date(0);
    return {
      id: `seed-${r.listKey}-${i}`,
      ...r,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: null,
    };
  }

  async activeRows(listKey: string): Promise<ListOption[]> {
    return (await this.rows(listKey)).filter((r) => r.isActive);
  }

  async activeCodes(listKey: string): Promise<Set<string>> {
    return new Set((await this.activeRows(listKey)).map((r) => r.code));
  }

  /**
   * Throws VALIDATION_FAILED (ENUM) unless `value` is an active code of the list. `keep` is the value the record
   * already has: an unchanged value stays valid even when the option was hidden later.
   */
  async assertCode(
    listKey: string,
    value: string,
    field: string,
    keep?: string | null,
  ): Promise<void> {
    if (keep !== undefined && keep !== null && value === keep) return;
    const codes = await this.activeCodes(listKey);
    if (!codes.has(value)) throw bad(field, 'ENUM', { values: [...codes].join(', ') });
  }

  /**
   * Location.state stores the English name (as it always has). Returns the canonical stored spelling of an active
   * STATE label (case-insensitive), or throws. An unchanged `keep` value is accepted as is.
   */
  async resolveStateName(value: string, field = 'state', keep?: string | null): Promise<string> {
    if (keep !== undefined && keep !== null && value === keep) return value;
    const rows = await this.activeRows('STATE');
    const key = value.trim().toLowerCase();
    const hit = rows.find((r) => r.label.toLowerCase() === key || r.code.toLowerCase() === key);
    if (!hit) throw bad(field, 'ENUM', { values: rows.map((r) => r.label).join(', ') });
    return hit.label;
  }

  /** Picker rows for `/lookups/options`: active only, ordered by sortOrder then label. */
  async lookup(listKey: string): Promise<LookupItem[]> {
    if (!optionListDef(listKey)) throw new AppException('NOT_FOUND');
    return (await this.activeRows(listKey)).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.label,
      nameHi: r.labelHi,
    }));
  }

  /** Same page envelope as the other lookups (a list is never paged: it is short). */
  async lookupPage(listKey: string): Promise<Page<LookupItem>> {
    const data = await this.lookup(listKey);
    return toPage(data, data.length, { page: 1, pageSize: Math.max(1, data.length) });
  }

  // ------------------------------------------------------------------ admin reads
  async lists() {
    const groups = await this.prisma.listOption.groupBy({
      by: ['listKey', 'isActive'],
      _count: { _all: true },
    });
    return OPTION_LISTS.map((d: OptionListDef) => {
      const mine = groups.filter((g) => g.listKey === d.key);
      const count = (a: boolean) => mine.find((g) => g.isActive === a)?._count._all ?? 0;
      return {
        key: d.key,
        kind: d.kind,
        active: count(true),
        inactive: count(false),
        total: count(true) + count(false),
      };
    });
  }

  async list(q: ListOptionListQueryDto): Promise<Page<unknown>> {
    if (q.listKey && !optionListDef(q.listKey)) throw new AppException('NOT_FOUND');
    const where: Prisma.ListOptionWhereInput = {
      ...(q.listKey ? { listKey: q.listKey } : {}),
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
      ['listKey', 'code', 'label', 'sortOrder', 'createdAt'],
      [{ listKey: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    );
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.listOption.findMany({ where, orderBy, ...toSkipTake(q) }),
      this.prisma.listOption.count({ where }),
    ]);
    const kinds = new Map(OPTION_LISTS.map((d) => [d.key as string, d.kind]));
    return toPage(
      rows.map((r) => ({ ...r, kind: kinds.get(r.listKey) ?? 'open' })),
      total,
      q,
    );
  }

  // ------------------------------------------------------------------ admin writes
  private def(listKey: string): OptionListDef {
    const d = optionListDef(listKey);
    if (!d) throw new AppException('NOT_FOUND');
    return d;
  }

  async get(id: string): Promise<ListOption> {
    const r = await this.prisma.listOption.findUnique({ where: { id } });
    if (!r) throw new AppException('NOT_FOUND');
    return r;
  }

  async create(dto: CreateListOptionDto, user: AuthUser) {
    const def = this.def(dto.listKey);
    if (def.kind === 'fixed')
      throw bad('listKey', 'ENUM', {
        values: OPTION_LISTS.filter((l) => l.kind === 'open')
          .map((l) => l.key)
          .join(', '),
      });
    const dup = await this.prisma.listOption.findUnique({
      where: { listKey_code: { listKey: dto.listKey, code: dto.code } },
    });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { existing: dup.label, id: dup.id },
        { errors: [{ field: 'code', code: 'UNIQUE' }] },
      );
    let sortOrder = dto.sortOrder;
    if (sortOrder === undefined) {
      const max = await this.prisma.listOption.aggregate({
        where: { listKey: dto.listKey },
        _max: { sortOrder: true },
      });
      sortOrder = (max._max.sortOrder ?? 0) + 10;
    }
    const row = await this.prisma.audited.listOption.create({
      data: {
        listKey: dto.listKey,
        code: dto.code,
        label: dto.label,
        labelHi: dto.labelHi,
        sortOrder,
        isSystem: false,
        createdBy: user.id,
      },
    });
    this.invalidate(dto.listKey);
    return row;
  }

  /** The code is never editable; fixed lists cannot be hidden; open values are hidden, never deleted. */
  async update(id: string, dto: UpdateListOptionDto) {
    const cur = await this.get(id);
    const def = this.def(cur.listKey);
    if (dto.isActive !== undefined && def.kind === 'fixed') throw bad('isActive', 'UNKNOWN_FIELD');
    const row = await this.prisma.audited.listOption.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.labelHi !== undefined ? { labelHi: dto.labelHi } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    this.invalidate(cur.listKey);
    return row;
  }

  /** `ids` is the full new order of the list; rows whose position changed are renumbered 10, 20, 30... */
  async reorder(dto: ReorderListOptionsDto) {
    this.def(dto.listKey);
    const rows = await this.prisma.listOption.findMany({ where: { listKey: dto.listKey } });
    const known = new Set(rows.map((r) => r.id));
    if (new Set(dto.ids).size !== dto.ids.length || dto.ids.some((i) => !known.has(i)))
      throw bad('ids', 'REF_NOT_FOUND');
    const byId = new Map(rows.map((r) => [r.id, r]));
    const rest = rows
      .filter((r) => !dto.ids.includes(r.id))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const order = [...dto.ids, ...rest.map((r) => r.id)];
    let changed = 0;
    for (const [i, id] of order.entries()) {
      const sortOrder = (i + 1) * 10;
      if (byId.get(id)!.sortOrder === sortOrder) continue;
      await this.prisma.audited.listOption.update({ where: { id }, data: { sortOrder } });
      changed++;
    }
    this.invalidate(dto.listKey);
    return { updated: changed };
  }
}
