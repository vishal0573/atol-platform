import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate, effectiveFieldGroups } from '../../common/field-mask/field-groups';
import { maskConfidential } from '../../common/field-mask/mask';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { ScopeService } from '../../common/scope';
import { REPORT_TZ } from '../analytics/domain/period';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import { plain } from '../requirements/plain';
import { REGISTER_NAMES, RegisterName, RegisterQueryDto } from './dto/registers.dto';
import { REGISTER_COLUMNS, RegisterColumn, SORTABLE } from './register-columns';
import {
  RegisterFilter,
  enquiryWhere,
  failedPlacementWhere,
  lostBusinessWhere,
  placementWhere,
  quoteWhere,
} from './register-filters';

/** One export is produced in the request; more rows than this must be narrowed (background jobs are a later step). */
export const EXPORT_MAX_ROWS = 10_000;
/** Concurrent exports per user (M13 s4). */
export const EXPORT_MAX_CONCURRENT = 3;
const IST_MS = 5.5 * 3_600_000;
const RUPEES = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00';

const ENQUIRY_INCLUDE = {
  client: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
  reason: { select: { id: true, code: true, label: true, labelHi: true } },
  enquiryLines: {
    orderBy: { lineNo: 'asc' },
    select: {
      qty: true,
      route: {
        select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
      },
      vehicleType: { select: { name: true } },
    },
  },
  _count: { select: { quotes: true } },
} satisfies Prisma.EnquiryInclude;

const PLACEMENT_INCLUDE = {
  client: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
  reason: { select: { id: true, code: true, label: true, labelHi: true } },
  route: {
    select: {
      id: true,
      origin: { select: { name: true } },
      destination: { select: { name: true } },
    },
  },
  vehicleType: { select: { id: true, name: true } },
  placementAllocations: { select: { ratePaise: true, status: true, isInternalRate: true } },
} satisfies Prisma.PlacementInclude;

const QUOTE_INCLUDE = {
  vendor: { select: { id: true, firm: true } },
  vehicleType: { select: { id: true, name: true } },
  enquiry: { select: { id: true, number: true, type: true } },
  placement: { select: { id: true, number: true } },
  quoteRevisions: {
    orderBy: { revisionNo: 'asc' },
    select: { revisionNo: true, ratePaise: true, source: true, createdAt: true },
  },
} satisfies Prisma.QuoteInclude;

type EnquiryRow = Prisma.EnquiryGetPayload<{ include: typeof ENQUIRY_INCLUDE }>;
type PlacementRow = Prisma.PlacementGetPayload<{ include: typeof PLACEMENT_INCLUDE }>;
type QuoteRow = Prisma.QuoteGetPayload<{ include: typeof QUOTE_INCLUDE }>;

const routeName = (r: { origin: { name: string }; destination: { name: string } }) =>
  `${r.origin.name} - ${r.destination.name}`;
const uniq = (xs: string[]) => [...new Set(xs)];

function presentEnquiry(e: EnquiryRow) {
  const { enquiryLines, _count, ...rest } = e;
  return plain({
    ...rest,
    qty: enquiryLines.reduce((s, l) => s + l.qty, 0),
    quotesCount: _count.quotes,
    routesText: uniq(enquiryLines.map((l) => routeName(l.route))).join('; '),
    vehicleTypesText: uniq(enquiryLines.map((l) => l.vehicleType.name)).join('; '),
  });
}

function presentPlacement(p: PlacementRow, user: AuthUser) {
  const { placementAllocations, ...rest } = p;
  const rated = placementAllocations.filter(
    (a) =>
      a.ratePaise !== null && ['CONFIRMED', 'COMPLETED'].includes(a.status) && !a.isInternalRate,
  );
  const out: Record<string, unknown> = {
    ...rest,
    routeText: routeName(p.route),
  };
  // vendor (buy) rates and margin are decided here as well as by the response mask: a column the caller may not see is never built
  if (canSeeVendorRate(user) && rated.length)
    out['avgVendorRate'] = Math.round(
      rated.reduce((s, a) => s + Number(a.ratePaise), 0) / rated.length,
    );
  if (user.fieldGroups.has('margin') && p.clientRatePaise !== null && rated.length)
    out['marginPaise'] = rated.reduce(
      (s, a) => s + (Number(p.clientRatePaise) - Number(a.ratePaise)),
      0,
    );
  return plain(out);
}

function presentQuote(q: QuoteRow, user: AuthUser) {
  const { enquiry, placement, quoteRevisions, ...rest } = q;
  const vendorRate = canSeeVendorRate(user);
  const base = {
    ...rest,
    requirement: enquiry
      ? { kind: 'ENQUIRY', id: enquiry.id, number: enquiry.number, type: enquiry.type }
      : placement
        ? { kind: 'PLACEMENT', id: placement.id, number: placement.number, type: 'PLACEMENT' }
        : null,
    revisions: quoteRevisions.map((r) => ({
      revisionNo: r.revisionNo,
      source: r.source,
      createdAt: r.createdAt,
      ...(vendorRate ? { ratePaise: r.ratePaise } : {}),
    })),
  };
  if (!vendorRate) {
    delete (base as Record<string, unknown>)['ratePaise'];
    delete (base as Record<string, unknown>)['rate2Paise'];
    delete (base as Record<string, unknown>)['benchmark'];
  }
  return plain(base);
}

interface Source {
  where: (f: RegisterFilter, user: AuthUser) => Promise<Record<string, unknown>>;
  find: (a: {
    where: unknown;
    orderBy: unknown;
    skip?: number;
    take?: number;
  }) => Promise<unknown[]>;
  count: (where: unknown) => Promise<number>;
  present: (row: unknown, user: AuthUser) => unknown;
  defaultSort: Record<string, 'asc' | 'desc'>[];
}

/** The five registers (M13 US-M13-07, ATOL-516), scope-filtered on the server, with Excel / CSV export (US-M13-08). */
@Injectable()
export class RegistersService {
  private readonly sources: Record<RegisterName, Source>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly i18n: I18nService,
  ) {
    const p = this.prisma;
    this.sources = {
      enquiries: {
        where: async (f, u) => this.scope.scoped(u, 'Enquiry', enquiryWhere(f, u.employeeId)),
        find: (a) =>
          p.enquiry.findMany({
            where: a.where as never,
            orderBy: a.orderBy as never,
            skip: a.skip,
            take: a.take,
            include: ENQUIRY_INCLUDE,
          }),
        count: (w) => p.enquiry.count({ where: w as never }),
        present: (r) => presentEnquiry(r as EnquiryRow),
        defaultSort: [{ createdAt: 'desc' }],
      },
      'lost-business': {
        where: async (f, u) => this.scope.scoped(u, 'Enquiry', lostBusinessWhere(f, u.employeeId)),
        find: (a) =>
          p.enquiry.findMany({
            where: a.where as never,
            orderBy: a.orderBy as never,
            skip: a.skip,
            take: a.take,
            include: ENQUIRY_INCLUDE,
          }),
        count: (w) => p.enquiry.count({ where: w as never }),
        present: (r) => presentEnquiry(r as EnquiryRow),
        defaultSort: [{ createdAt: 'desc' }],
      },
      placements: {
        where: async (f, u) => this.scope.scoped(u, 'Placement', placementWhere(f, u.employeeId)),
        find: (a) =>
          p.placement.findMany({
            where: a.where as never,
            orderBy: a.orderBy as never,
            skip: a.skip,
            take: a.take,
            include: PLACEMENT_INCLUDE,
          }),
        count: (w) => p.placement.count({ where: w as never }),
        present: (r, u) => presentPlacement(r as PlacementRow, u),
        defaultSort: [{ createdAt: 'desc' }],
      },
      'failed-placements': {
        where: async (f, u) =>
          this.scope.scoped(u, 'Placement', failedPlacementWhere(f, u.employeeId)),
        find: (a) =>
          p.placement.findMany({
            where: a.where as never,
            orderBy: a.orderBy as never,
            skip: a.skip,
            take: a.take,
            include: PLACEMENT_INCLUDE,
          }),
        count: (w) => p.placement.count({ where: w as never }),
        present: (r, u) => presentPlacement(r as PlacementRow, u),
        defaultSort: [{ createdAt: 'desc' }],
      },
      quotes: {
        where: async (f, u) => this.scope.scoped(u, 'Quote', quoteWhere(f)),
        find: (a) =>
          p.quote.findMany({
            where: a.where as never,
            orderBy: a.orderBy as never,
            skip: a.skip,
            take: a.take,
            include: QUOTE_INCLUDE,
          }),
        count: (w) => p.quote.count({ where: w as never }),
        present: (r, u) => presentQuote(r as QuoteRow, u),
        defaultSort: [{ receivedAt: 'desc' }],
      },
    };
  }

  static isRegister(name: string): name is RegisterName {
    return (REGISTER_NAMES as readonly string[]).includes(name);
  }

  private src(name: string): Source {
    if (!RegistersService.isRegister(name)) throw new AppException('NOT_FOUND');
    return this.sources[name];
  }

  private orderBy(name: RegisterName, user: AuthUser, sort?: string) {
    if (sort && /(^|,)-?ratePaise/.test(sort) && !canSeeVendorRate(user))
      throw new AppException('FIELD_NOT_ALLOWED', undefined, {
        errors: [{ field: 'sort', code: 'UNKNOWN_FIELD' }],
      });
    return parseSort(sort, SORTABLE[name], this.src(name).defaultSort);
  }

  /** Columns this viewer may see (the response mask removes the values; this tells the client which columns to draw). */
  columnsFor(name: RegisterName, user: AuthUser): RegisterColumn[] {
    const groups = effectiveFieldGroups(user);
    return REGISTER_COLUMNS[name].filter((c) => !c.group || groups.has(c.group));
  }

  /** `where` of a register for this viewer: also used by dashboards so a tile and its list always agree. */
  whereFor(name: RegisterName, f: RegisterFilter, user: AuthUser) {
    return this.src(name).where(f, user);
  }

  async list(name: string, q: RegisterQueryDto, user: AuthUser) {
    const s = this.src(name);
    const reg = name as RegisterName;
    const where = await s.where(q, user);
    const orderBy = this.orderBy(reg, user, q.sort);
    const [rows, total] = await Promise.all([
      s.find({ where, orderBy, ...toSkipTake(q) }),
      s.count(where),
    ]);
    const page = toPage(
      rows.map((r) => s.present(r, user)),
      total,
      q,
    );
    return {
      ...page,
      columns: this.columnsFor(reg, user).map((c) => ({ key: c.key, type: c.type })),
    };
  }

  // ------------------------------------------------------------------ export

  private async acquire(user: AuthUser): Promise<() => Promise<void>> {
    const key = `exports:running:${user.id}`;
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

  async export(name: string, q: RegisterQueryDto & { format?: 'xlsx' | 'csv' }, user: AuthUser) {
    const s = this.src(name);
    const reg = name as RegisterName;
    const release = await this.acquire(user);
    try {
      const where = await s.where(q, user);
      const total = await s.count(where);
      if (total > EXPORT_MAX_ROWS)
        throw new AppException('EXPORT_TOO_LARGE', { max: EXPORT_MAX_ROWS });
      const orderBy = this.orderBy(reg, user, q.sort);
      const rows = await s.find({ where, orderBy, take: EXPORT_MAX_ROWS });
      // same mask as every response: confidential keys are dropped unless the viewer holds the group
      const presented = maskConfidential(
        rows.map((r) => s.present(r, user)),
        effectiveFieldGroups(user),
      ).value as Record<string, unknown>[];
      const cols = this.columnsFor(reg, user);
      const format = q.format ?? 'xlsx';
      const buffer = await this.build(reg, presented, cols, format, user);
      await this.audit.record({
        action: 'EXPORT',
        entity: 'Register',
        entityId: null,
        reason: `${name} export (${format}), ${presented.length} rows`,
        after: {
          report: name,
          format,
          rows: presented.length,
          columns: cols.map((c) => c.key),
          filters: Object.fromEntries(
            Object.entries(q).filter(
              ([k, v]) => v !== undefined && !['page', 'pageSize', 'format'].includes(k),
            ),
          ),
        },
      });
      return {
        buffer,
        rows: presented.length,
        format,
        filename: `atol-${name}-${formatInTimeZone(new Date(), REPORT_TZ, 'yyyyMMdd-HHmm')}.${format}`,
      };
    } finally {
      await release();
    }
  }

  private cell(
    col: RegisterColumn,
    row: Record<string, unknown>,
    csv: boolean,
    tr: (k: string) => string,
  ) {
    const v = col.path
      .split('.')
      .reduce<unknown>(
        (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
        row,
      );
    if (v === undefined || v === null || v === '') return '';
    switch (col.type) {
      case 'money':
        return Number(v) / 100;
      case 'bool':
        return v ? tr('yes') : tr('no');
      case 'datetime': {
        const d = new Date(v as string | Date);
        if (csv) return formatInTimeZone(d, REPORT_TZ, 'dd-MM-yyyy HH:mm');
        return new Date(d.getTime() + IST_MS); // Excel shows the IST wall clock
      }
      default:
        return safeCell(v as unknown);
    }
  }

  private async build(
    name: RegisterName,
    rows: Record<string, unknown>[],
    cols: RegisterColumn[],
    format: 'xlsx' | 'csv',
    user: AuthUser,
  ): Promise<Buffer> {
    const lang = user.language;
    const tr = (key: string) => this.i18n.translate(`registers.export.${key}`, { lang }) as string;
    const csv = format === 'csv';
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(tr(`sheet.${name}`));
    ws.addRow(cols.map((c) => tr(`col.${c.key}`) + (c.type === 'money' ? ' (INR)' : ''))).font = {
      bold: true,
    };
    for (const row of rows) ws.addRow(cols.map((c) => this.cell(c, row, csv, tr)).map(safeCell));
    cols.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.width;
      if (c.type === 'money') col.numFmt = RUPEES;
      if (c.type === 'datetime') col.numFmt = 'dd-mm-yyyy hh:mm';
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    if (csv) return Buffer.concat([Buffer.from('\uFEFF'), Buffer.from(await wb.csv.writeBuffer())]);
    return toBuffer(wb);
  }
}
