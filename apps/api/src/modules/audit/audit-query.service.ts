import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { CursorPage } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { groupOfKey, maskConfidential } from '../../common/field-mask';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { AuditQueryDto } from './dto/audit.dto';

// Entries carry the branch of the actor/record; non-company viewers see their own branches only (M14-02 #4).
registerScopeRule('AuditLog', { branch: 'branchId' });

const MAX_RANGE_MS = 366 * 86_400_000;

export interface AuditDiffEntry {
  field: string;
  before?: unknown;
  after?: unknown;
  /** The value is confidential and the viewer lacks the group: only "changed" is shown. */
  masked?: boolean;
}

type Row = Prisma.AuditLogGetPayload<object>;

/** Field-by-field top-level diff; confidential fields appear as `masked` without values (M14-06 #3). */
export function diffAudit(
  before: unknown,
  after: unknown,
  allowed: ReadonlySet<string>,
): AuditDiffEntry[] {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const out: AuditDiffEntry[] = [];
  for (const field of [...new Set([...Object.keys(b), ...Object.keys(a)])].sort()) {
    if (JSON.stringify(b[field]) === JSON.stringify(a[field])) continue;
    const group = groupOfKey(field);
    out.push(
      group && !allowed.has(group)
        ? { field, masked: true }
        : { field, before: b[field], after: a[field] },
    );
  }
  return out;
}

@Injectable()
export class AuditQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /** Row for callers: before/after masked per field group, plus the diff. */
  present(row: Row, user: AuthUser) {
    const before = maskConfidential(row.before, user.fieldGroups).value;
    const after = maskConfidential(row.after, user.fieldGroups).value;
    return {
      ...row,
      before,
      after,
      diff: diffAudit(row.before, row.after, user.fieldGroups),
    };
  }

  async list(
    q: AuditQueryDto,
    user: AuthUser,
  ): Promise<CursorPage<unknown> & { meta: { total?: number } }> {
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
    const base = await this.scope.scoped<Prisma.AuditLogWhereInput>(user, 'AuditLog', { AND: and });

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
    return {
      data: page.data.map((r) => this.present(r, user)),
      meta: { ...page.meta, ...(total === undefined ? {} : { total }) },
    };
  }

  async get(id: string, user: AuthUser) {
    const row = await this.scope.requireVisible(
      user,
      'AuditLog',
      (where) => this.prisma.auditLog.findFirst({ where: where as Prisma.AuditLogWhereInput }),
      { id },
    );
    return this.present(row, user);
  }
}
