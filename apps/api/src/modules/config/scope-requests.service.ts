import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { REPORT_TZ } from '../analytics/domain/period';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import { EXPORT_MAX_CONCURRENT, EXPORT_MAX_ROWS } from '../registers/registers.service';
import type { CreateScopeRequestDto, ScopeRequestQueryDto } from './dto/feature-flags.dto';

const view = (r: {
  id: string;
  number: number;
  title: string;
  description: string;
  status: string;
  requesterName: string;
  createdAt: Date;
  closedAt: Date | null;
  closeNote: string | null;
}) => ({
  id: r.id,
  number: r.number,
  title: r.title,
  description: r.description,
  status: r.status,
  requesterName: r.requesterName,
  createdAt: r.createdAt.toISOString(),
  closedAt: r.closedAt?.toISOString() ?? null,
  closeNote: r.closeNote,
});

/**
 * Scope requests (US-M16-10 AC2): needs outside the signed agreement. Not the approval-gated edits of
 * `approvals/change-requests`. A request is never deleted; it is closed with a note. Every change is audited.
 */
@Injectable()
export class ScopeRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly i18n: I18nService,
  ) {}

  private where(
    q: Pick<ScopeRequestQueryDto, 'status' | 'q'>,
  ): Prisma.ScopeChangeRequestWhereInput {
    const text = q.q?.trim();
    return {
      ...(q.status ? { status: q.status } : {}),
      ...(text
        ? {
            OR: [
              { title: { contains: text, mode: 'insensitive' } },
              { description: { contains: text, mode: 'insensitive' } },
              { requesterName: { contains: text, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async list(q: ScopeRequestQueryDto) {
    const where = this.where(q);
    const [rows, total] = await Promise.all([
      this.prisma.scopeChangeRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
        ...toSkipTake(q),
      }),
      this.prisma.scopeChangeRequest.count({ where }),
    ]);
    return toPage(rows.map(view), total, q);
  }

  async create(actor: AuthUser, dto: CreateScopeRequestDto) {
    // the user's own display name, with the same fallback chain as GET /me (employee, contact, email, mobile)
    const account = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        email: true,
        mobile: true,
        employee: { select: { name: true } },
        vendorContact: { select: { name: true } },
      },
    });
    const requesterName =
      account?.employee?.name ?? account?.vendorContact?.name ?? account?.email ?? account?.mobile;
    if (!requesterName) throw new AppException('FORBIDDEN');
    const title = dto.title.trim();
    const description = dto.description.trim();
    if (title.length < 3 || description.length < 10) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [
          title.length < 3
            ? { field: 'title', code: 'MIN', params: { min: 3 } }
            : { field: 'description', code: 'MIN', params: { min: 10 } },
        ],
      });
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.scopeChangeRequest.create({
        data: {
          title,
          description,
          requesterId: actor.id,
          requesterName,
        },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'ScopeChangeRequest',
          entityId: created.id,
          actorId: actor.id,
          after: { number: created.number, title, status: 'OPEN' },
        },
        tx,
      );
      return created;
    });
    return view(row);
  }

  async close(actor: AuthUser, id: string, note?: string) {
    const existing = await this.prisma.scopeChangeRequest.findUnique({ where: { id } });
    if (!existing) throw new AppException('NOT_FOUND');
    if (existing.status === 'CLOSED') throw new AppException('SCOPE_REQUEST_CLOSED');
    const row = await this.prisma.$transaction(async (tx) => {
      const res = await tx.scopeChangeRequest.updateMany({
        where: { id, status: 'OPEN' },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          closedById: actor.id,
          closeNote: note?.trim() || null,
        },
      });
      if (res.count === 0) throw new AppException('SCOPE_REQUEST_CLOSED');
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'ScopeChangeRequest',
          entityId: id,
          actorId: actor.id,
          before: { status: 'OPEN' },
          after: { status: 'CLOSED', note: note?.trim() || null },
        },
        tx,
      );
      return tx.scopeChangeRequest.findUniqueOrThrow({ where: { id } });
    });
    return view(row);
  }

  private async acquire(user: AuthUser): Promise<() => Promise<void>> {
    const key = `exports:running:${user.id}`; // the same counter as the other exports
    const n = await this.redis.cache.incr(key).catch(() => 1);
    await this.redis.cache.expire(key, 600).catch(() => undefined);
    if (n > EXPORT_MAX_CONCURRENT) {
      await this.redis.cache.decr(key).catch(() => undefined);
      throw new AppException('EXPORT_LIMIT_REACHED', { max: EXPORT_MAX_CONCURRENT });
    }
    return async () => {
      await this.redis.cache.decr(key).catch(() => undefined);
    };
  }

  /** Excel for the project team, same filters as the list; audited as EXPORT. */
  async export(q: Pick<ScopeRequestQueryDto, 'status' | 'q'>, user: AuthUser) {
    const release = await this.acquire(user);
    try {
      const rows = await this.prisma.scopeChangeRequest.findMany({
        where: this.where(q),
        orderBy: [{ number: 'asc' }],
        take: EXPORT_MAX_ROWS + 1,
      });
      if (rows.length > EXPORT_MAX_ROWS) throw new AppException('EXPORT_TOO_LARGE');
      const tr = (key: string) =>
        this.i18n.translate(`scope.export.${key}`, { lang: user.language }) as string;
      const fmt = (d: Date) => formatInTimeZone(d, REPORT_TZ, 'dd-MM-yyyy HH:mm');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(tr('sheet'));
      ws.addRow(
        [
          'number',
          'title',
          'description',
          'requester',
          'raised_at',
          'status',
          'closed_at',
          'close_note',
        ].map((c) => tr(`col.${c}`)),
      ).font = { bold: true };
      for (const r of rows) {
        ws.addRow(
          [
            r.number,
            r.title,
            r.description,
            r.requesterName,
            fmt(r.createdAt),
            tr(`status.${r.status}`),
            r.closedAt ? fmt(r.closedAt) : '',
            r.closeNote ?? '',
          ].map(safeCell),
        );
      }
      [8, 36, 70, 24, 18, 12, 18, 40].forEach((w, i) => (ws.getColumn(i + 1).width = w));
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      const buffer = await toBuffer(wb);
      await this.audit.record({
        action: 'EXPORT',
        entity: 'ScopeChangeRequest',
        entityId: null,
        actorId: user.id,
        reason: `Scope requests export (xlsx), ${rows.length} rows`,
        after: { report: 'scope-requests', format: 'xlsx', rows: rows.length, filters: q },
      });
      return {
        buffer,
        rows: rows.length,
        filename: `atol-scope-requests-${formatInTimeZone(new Date(), REPORT_TZ, 'yyyyMMdd-HHmm')}.xlsx`,
      };
    } finally {
      await release();
    }
  }
}
