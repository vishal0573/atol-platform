import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { I18nService } from 'nestjs-i18n';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { CursorPage } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { effectiveFieldGroups, groupOfKey, maskConfidential } from '../../common/field-mask';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { safeCell } from '../imports/excel-io';
import { RequirementAccess } from '../requirements/requirement-access.service';
import { AuditActorQueryDto, AuditExportQueryDto, AuditQueryDto } from './dto/audit.dto';
import type { CursorQueryDto } from '../../common/dto/pagination.dto';

// Entries carry the branch of the actor/record; non-company viewers see their own branches only (M14-02 #4).
registerScopeRule('AuditLog', { branch: 'branchId' });

const MAX_RANGE_MS = 366 * 86_400_000;
/** Hard cap of one export (rows of the audit log, before they are split into one line per changed field). */
export const EXPORT_MAX_ROWS = 5000;

/** Records whose own history screen exists (US-M14-06); the key is the audit `entity` name. */
export const HISTORY_ENTITIES = [
  'Vendor',
  'Client',
  'Enquiry',
  'Placement',
  'Quote',
  'Task',
] as const;
export type HistoryEntity = (typeof HISTORY_ENTITIES)[number];

export interface AuditDiffEntry {
  field: string;
  before?: unknown;
  after?: unknown;
  /** The value is confidential and the viewer lacks the group: only "changed" is shown. */
  masked?: boolean;
}

type Row = Prisma.AuditLogGetPayload<object>;

/** Display names resolved for a page of entries (one query each, never per row). */
export interface AuditNames {
  actors: Map<string, string>;
  branches: Map<string, string>;
}

/**
 * Field-by-field top-level diff; confidential fields appear as `masked` without values (M14-06 #3). Values of the
 * other fields are masked recursively, so a nested confidential key (lines[].targetRatePaise, ratePaise ...) never
 * reaches a cell or the JSON of the diff.
 */
export function diffAudit(
  before: unknown,
  after: unknown,
  allowed: ReadonlySet<string>,
): AuditDiffEntry[] {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const mb = maskConfidential(b, allowed).value as Record<string, unknown>;
  const ma = maskConfidential(a, allowed).value as Record<string, unknown>;
  const out: AuditDiffEntry[] = [];
  for (const field of [...new Set([...Object.keys(b), ...Object.keys(a)])].sort()) {
    if (JSON.stringify(b[field]) === JSON.stringify(a[field])) continue;
    const group = groupOfKey(field);
    out.push(
      group && !allowed.has(group)
        ? { field, masked: true }
        : { field, before: mb[field], after: ma[field] },
    );
  }
  return out;
}

@Injectable()
export class AuditQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly i18n: I18nService,
    private readonly access: RequirementAccess,
  ) {}

  /**
   * US-M14-06: the record must be visible to the caller through the same data-scope rule as its own detail route
   * (outside the scope = 404, never 403). Resolved here so the history cannot reveal a record the caller cannot open.
   */
  private async assertRecordVisible(entity: HistoryEntity, id: string, user: AuthUser) {
    const found = async <T>(
      f: (where: Record<string, unknown>) => Promise<T | null>,
      model: string,
      where: Record<string, unknown>,
    ) => this.scope.requireVisible(user, model, f, where);
    switch (entity) {
      case 'Vendor':
        await found(
          (w) =>
            this.prisma.vendor.findFirst({
              where: w as Prisma.VendorWhereInput,
              select: { id: true },
            }),
          'Vendor',
          { id, deletedAt: null },
        );
        return;
      case 'Client':
        await found(
          (w) =>
            this.prisma.client.findFirst({
              where: w as Prisma.ClientWhereInput,
              select: { id: true },
            }),
          'Client',
          { id },
        );
        return;
      case 'Task':
        await found(
          (w) =>
            this.prisma.task.findFirst({ where: w as Prisma.TaskWhereInput, select: { id: true } }),
          'Task',
          { id },
        );
        return;
      case 'Enquiry':
        await this.requirementVisible('Enquiry', id, user);
        return;
      case 'Placement':
        await this.requirementVisible('Placement', id, user);
        return;
      case 'Quote': {
        const q = await this.prisma.quote.findUnique({
          where: { id },
          select: { enquiryId: true, placementId: true },
        });
        if (!q) throw new AppException('NOT_FOUND');
        if (q.placementId) await this.requirementVisible('Placement', q.placementId, user);
        else if (q.enquiryId) await this.requirementVisible('Enquiry', q.enquiryId, user);
        else throw new AppException('NOT_FOUND');
      }
    }
  }

  private async requirementVisible(model: 'Enquiry' | 'Placement', id: string, user: AuthUser) {
    const where = await this.access.visible(user, model, { id, deletedAt: null });
    const row =
      model === 'Enquiry'
        ? await this.prisma.enquiry.findFirst({
            where: where as Prisma.EnquiryWhereInput,
            select: { id: true },
          })
        : await this.prisma.placement.findFirst({
            where: where as Prisma.PlacementWhereInput,
            select: { id: true },
          });
    if (!row) throw new AppException('NOT_FOUND');
  }

  /**
   * History of one record, newest first. Entries are masked per the caller's field groups exactly like the main log
   * (`present`); the data scope is the record's own scope, not the audit row branch.
   */
  async recordHistory(entityParam: string, id: string, q: CursorQueryDto, user: AuthUser) {
    const entity = HISTORY_ENTITIES.find((e) => e.toLowerCase() === entityParam.toLowerCase());
    if (!entity)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'entity', code: 'UNSUPPORTED_ENTITY' }],
      });
    await this.assertRecordVisible(entity, id, user);
    const base: Prisma.AuditLogWhereInput = { entity, entityId: id };
    const cur = decodeCursor<{ at: string; id: string }>(q.cursor);
    const where: Prisma.AuditLogWhereInput = cur
      ? {
          AND: [
            base,
            {
              OR: [{ at: { lt: new Date(cur.at) } }, { at: new Date(cur.at), id: { lt: cur.id } }],
            },
          ],
        }
      : base;
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const page = toCursorPage(rows, q.limit, (r) => ({ at: r.at.toISOString(), id: r.id }));
    const names = await this.namesFor(page.data);
    return { data: page.data.map((r) => this.present(r, user, names)), meta: page.meta };
  }

  /** User and branch display names for the rows: staff by employee name, partner users by contact name. */
  async namesFor(rows: Row[]): Promise<AuditNames> {
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
    const branchIds = [...new Set(rows.map((r) => r.branchId).filter((x): x is string => !!x))];
    const [users, branches] = await Promise.all([
      actorIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: {
              id: true,
              mobile: true,
              employee: { select: { name: true } },
              vendorContact: { select: { name: true } },
            },
          })
        : [],
      branchIds.length
        ? this.prisma.branch.findMany({
            where: { id: { in: branchIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);
    return {
      actors: new Map(
        users.map((u) => [u.id, u.employee?.name ?? u.vendorContact?.name ?? u.mobile]),
      ),
      branches: new Map(branches.map((b) => [b.id, b.name])),
    };
  }

  /** Row for callers: before/after masked per field group, plus the diff, actor and branch names. */
  present(row: Row, user: AuthUser, names?: AuditNames) {
    const groups = effectiveFieldGroups(user);
    const before = maskConfidential(row.before, groups).value;
    const after = maskConfidential(row.after, groups).value;
    return {
      ...row,
      actorName: row.actorId ? (names?.actors.get(row.actorId) ?? null) : null,
      branchName: row.branchId ? (names?.branches.get(row.branchId) ?? null) : null,
      before,
      after,
      diff: diffAudit(row.before, row.after, groups),
    };
  }

  async list(
    q: AuditQueryDto,
    user: AuthUser,
  ): Promise<CursorPage<unknown> & { meta: { total?: number } }> {
    const base = await this.baseWhere(q, user);
    const cur = decodeCursor<{ at: string; id: string }>(q.cursor);
    const where: Prisma.AuditLogWhereInput = cur
      ? {
          AND: [
            base,
            {
              OR: [{ at: { lt: new Date(cur.at) } }, { at: new Date(cur.at), id: { lt: cur.id } }],
            },
          ],
        }
      : base;
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const page = toCursorPage(rows, q.limit, (r) => ({ at: r.at.toISOString(), id: r.id }));
    const total = q.withTotal ? await this.prisma.auditLog.count({ where: base }) : undefined;
    const names = await this.namesFor(page.data);
    return {
      data: page.data.map((r) => this.present(r, user, names)),
      meta: { ...page.meta, ...(total === undefined ? {} : { total }) },
    };
  }

  /** Validated range + filters + data scope, shared by the feed and the export. */
  private async baseWhere(
    q: Omit<AuditQueryDto, 'cursor' | 'limit' | 'withTotal'>,
    user: AuthUser,
  ): Promise<Prisma.AuditLogWhereInput> {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - MAX_RANGE_MS);
    if (from > to)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'from', code: 'INVALID_DATE_RANGE' }],
      });
    if (to.getTime() - from.getTime() > MAX_RANGE_MS)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'from', code: 'RANGE_TOO_LONG' }],
      });

    const and: Prisma.AuditLogWhereInput[] = [{ at: { gte: from, lte: to } }];
    if (q.entity) and.push({ entity: { equals: q.entity, mode: 'insensitive' } });
    if (q.entityId) and.push({ entityId: q.entityId });
    if (q.actorId) and.push({ actorId: q.actorId });
    if (q.action) and.push({ action: q.action });
    if (q.branchId) and.push({ branchId: q.branchId });
    return this.scope.scoped<Prisma.AuditLogWhereInput>(user, 'AuditLog', { AND: and });
  }

  async get(id: string, user: AuthUser) {
    const row = await this.scope.requireVisible(
      user,
      'AuditLog',
      (where) => this.prisma.auditLog.findFirst({ where: where as Prisma.AuditLogWhereInput }),
      { id },
    );
    return this.present(row, user, await this.namesFor([row]));
  }

  /** Actor picker for the filter: staff and partner users by name, mobile or email. */
  async actors(q: AuditActorQueryDto, user: AuthUser) {
    const term = q.q.trim();
    // the picker follows the viewer's data scope like the user directory (company scope sees everyone)
    const where = await this.scope.scoped<Prisma.UserWhereInput>(user, 'User', {
      OR: [
        { employee: { name: { contains: term, mode: 'insensitive' } } },
        { vendorContact: { name: { contains: term, mode: 'insensitive' } } },
        { mobile: { contains: term.replace(/\s/g, '') } },
        { email: { contains: term, mode: 'insensitive' } },
      ],
    });
    const users = await this.prisma.user.findMany({
      where,
      take: 20,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        type: true,
        mobile: true,
        employee: { select: { name: true } },
        vendorContact: { select: { name: true } },
      },
    });
    return {
      data: users.map((u) => ({
        id: u.id,
        type: u.type,
        name: u.employee?.name ?? u.vendorContact?.name ?? u.mobile,
      })),
    };
  }

  /**
   * Excel export of the filtered log (newest first, capped). One sheet row per changed field; masked fields
   * show "Restricted" and never the value. The export itself is audited (EXPORT).
   */
  async exportXlsx(
    q: AuditExportQueryDto,
    user: AuthUser,
  ): Promise<{ buffer: Buffer; rows: number; capped: boolean }> {
    const base = await this.baseWhere(q, user);
    const rows = await this.prisma.auditLog.findMany({
      where: base,
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: EXPORT_MAX_ROWS + 1,
    });
    const capped = rows.length > EXPORT_MAX_ROWS;
    const kept = capped ? rows.slice(0, EXPORT_MAX_ROWS) : rows;
    const names = await this.namesFor(kept);
    const lang = user.language;
    const tr = (key: string, args?: Record<string, unknown>) =>
      this.i18n.translate(`audit.export.${key}`, { lang, args }) as string;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(tr('sheet'));
    ws.addRow(
      [
        'time',
        'actor',
        'actor_role',
        'action',
        'entity',
        'entity_id',
        'branch',
        'reason',
        'field',
        'old',
        'new',
      ].map((k) => tr(`col.${k}`)),
    ).font = { bold: true };
    const show = (v: unknown): string => {
      if (v === undefined || v === null) return '';
      if (typeof v === 'boolean') return v ? tr('yes') : tr('no');
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    };
    for (const row of kept) {
      const p = this.present(row, user, names);
      const head = [
        row.at.toISOString(),
        p.actorName ?? '',
        row.actorRole ?? '',
        row.action,
        row.entity,
        row.entityId ?? '',
        p.branchName ?? '',
        row.reason ?? '',
      ];
      const lines = p.diff.length
        ? p.diff.map((d) => [
            d.field,
            d.masked ? tr('restricted') : show(d.before),
            d.masked ? tr('restricted') : show(d.after),
          ])
        : [['', '', '']];
      for (const l of lines) ws.addRow([...head, ...l].map(safeCell));
    }
    ws.columns.forEach((c, i) => {
      c.width = [22, 24, 14, 16, 18, 38, 22, 30, 22, 30, 30][i] ?? 20;
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    if (capped) ws.addRow([tr('capped', { max: EXPORT_MAX_ROWS })]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    await this.audit.record({
      action: 'EXPORT',
      entity: 'AuditLog',
      reason: `audit log export, ${kept.length} entries`,
      after: {
        rows: kept.length,
        capped,
        filters: {
          entity: q.entity,
          action: q.action,
          actorId: q.actorId,
          branchId: q.branchId,
          from: q.from,
          to: q.to,
        },
      },
    });
    return { buffer, rows: kept.length, capped };
  }
}
