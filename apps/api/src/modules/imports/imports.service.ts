import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { readAuditContext, snapshot } from '../../common/audit/audit.extension';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LocationsService } from '../masters/locations.service';
import { ApproveImportDto, ImportListQueryDto, UploadImportDto } from './dto/imports.dto';
import { ExcelJS, readSheet, safeCell, sniffKind, toBuffer } from './excel-io';
import { ImportFileStore } from './import-file.store';
import {
  BATCH_PREVIEW_ROWS,
  IMPORT_MAX_BYTES,
  Importer,
  ParsedRow,
  RowIssue,
  rowStatus,
} from './import.types';
import { branchesImporter } from './importers/branches.importer';
import { clientsImporter } from './importers/clients.importer';
import { employeesImporter } from './importers/employees.importer';
import { locationsImporter } from './importers/locations.importer';
import { quotesImporter } from '../quotes/quotes.importer';
import { ratesImporter } from '../rate-analysis/rates.importer';
import { routesImporter } from './importers/routes.importer';
import { vehicleTypesImporter } from './importers/vehicle-types.importer';
import { assertImportBatchVisible, importBatchScope } from './import-access';

type Lang = 'en' | 'hi';

interface StoredIssue extends RowIssue {
  row: number;
}

interface BatchSummary {
  originalName: string;
  columns: string[];
  counts: { total: number; valid: number; duplicates: number; errors: number; warnings: number };
  preview: {
    row: number;
    status: string;
    values: Record<string, string>;
    duplicateOf?: { id: string; label: string };
  }[];
  errors: StoredIssue[];
  warnings: StoredIssue[];
  sameFileCommittedBefore?: { batchId: string; committedAt: string | null };
  prerequisitesSkipped?: string;
  result?: { created: number; updated: number; skipped: number; onDuplicate: string };
  failure?: string;
}

const MIME = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
} as const;

/** Importable masters in the documented load order (M02 US-M02-11). */
const IMPORTERS: Importer<any, any>[] = [
  branchesImporter,
  employeesImporter,
  locationsImporter,
  routesImporter,
  vehicleTypesImporter,
  clientsImporter,
  quotesImporter,
  ratesImporter,
].sort((a, b) => a.loadOrder - b.loadOrder);

@Injectable()
export class ImportsService {
  private readonly byType = new Map(IMPORTERS.map((i) => [i.type, i]));

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly store: ImportFileStore,
    private readonly i18n: I18nService,
    private readonly cls: ClsService,
    private readonly locations: LocationsService,
  ) {}

  // ------------------------------------------------------------------ helpers
  private importer(type: string, user: AuthUser): Importer<any, any> {
    const imp = this.byType.get(type);
    if (!imp) throw new AppException('NOT_FOUND');
    if (!user.permissions.has(imp.permission)) throw new AppException('FORBIDDEN');
    return imp;
  }

  private tr(key: string, lang: Lang, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, { lang, args }) as string;
  }

  private messageOf(issue: RowIssue, lang: Lang): { message: string; hint: string } {
    const args = { column: issue.column ?? '', ...(issue.params ?? {}) };
    const hintCode =
      issue.code === 'LOCATION_NOT_FOUND' && issue.params?.['suggestion']
        ? 'LOCATION_NOT_FOUND_SUGGEST'
        : issue.code;
    return {
      message: this.tr(`import.row.${issue.code}`, lang, args),
      hint: this.tr(`import.hint.${hintCode}`, lang, args),
    };
  }

  // ------------------------------------------------------------------ centre: types and templates
  /** Importers the caller may use, in load order, with prerequisite status and the last committed run. */
  async listTypes(user: AuthUser) {
    const out = [];
    for (const imp of IMPORTERS) {
      if (!user.permissions.has(imp.permission)) continue;
      const missing: string[] = [];
      for (const p of imp.prerequisites)
        if (!(await p.satisfied(this.prisma))) missing.push(p.missing);
      const last = await this.prisma.importBatch.findFirst({
        where: { type: imp.batchType, status: 'COMMITTED', ...importBatchScope(user) },
        orderBy: { committedAt: 'desc' },
        select: { id: true, committedAt: true, validRows: true },
      });
      out.push({
        type: imp.type,
        loadOrder: imp.loadOrder,
        permission: imp.permission,
        columns: imp.columns,
        ready: missing.length === 0,
        missingPrerequisites: missing,
        lastCommitted: last,
      });
    }
    return out;
  }

  /** .xlsx template: Data (headers), Example, README (English and Hindi), Lists (allowed values). */
  async template(type: string, user: AuthUser): Promise<Buffer> {
    const imp = this.importer(type, user);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'ATOL';

    const data = wb.addWorksheet('Data');
    data.addRow(imp.columns.map((c) => (c.required ? `${c.key}*` : c.key)));
    data.getRow(1).font = { bold: true };
    imp.columns.forEach((c, i) => {
      data.getColumn(i + 1).width = Math.max(16, c.key.length + 6);
      if (c.required)
        data.getRow(1).getCell(i + 1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFF2CC' },
        };
    });
    data.views = [{ state: 'frozen', ySplit: 1 }];

    const example = wb.addWorksheet('Example');
    example.addRow(imp.columns.map((c) => c.key));
    example.addRow(imp.columns.map((c) => safeCell(c.example)));
    example.getRow(1).font = { bold: true };
    example.columns.forEach((c) => (c.width = 20));

    const readme = wb.addWorksheet('README');
    readme.addRow([
      this.tr('import.readme.title', 'en'),
      this.tr('import.readme.title', 'hi'),
    ]).font = {
      bold: true,
    };
    for (const k of ['limits', 'mandatory', 'formats', 'duplicates']) {
      readme.addRow([this.tr(`import.readme.${k}`, 'en'), this.tr(`import.readme.${k}`, 'hi')]);
    }
    readme.addRow([]);
    readme.addRow([
      'column',
      'required',
      'label (EN)',
      'label (HI)',
      'help (EN)',
      'help (HI)',
      'example',
      'allowed values',
    ]).font = { bold: true };
    for (const c of imp.columns) {
      readme.addRow([
        c.key,
        c.required ? 'YES' : 'no',
        this.tr(`import.col.${imp.type}.${c.key}.label`, 'en'),
        this.tr(`import.col.${imp.type}.${c.key}.label`, 'hi'),
        this.tr(`import.col.${imp.type}.${c.key}.help`, 'en'),
        this.tr(`import.col.${imp.type}.${c.key}.help`, 'hi'),
        safeCell(c.example),
        c.allowed?.join(', ') ?? '',
      ]);
    }
    readme.columns.forEach((c) => (c.width = 38));

    const lists = wb.addWorksheet('Lists');
    imp.columns
      .filter((c) => c.allowed)
      .forEach((c, i) => {
        lists.getCell(1, i + 1).value = c.key;
        lists.getCell(1, i + 1).font = { bold: true };
        (c.allowed ?? []).forEach((v, r) => (lists.getCell(r + 2, i + 1).value = v));
      });
    return toBuffer(wb);
  }

  // ------------------------------------------------------------------ validation
  private async validate(
    imp: Importer<any, any>,
    buffer: Buffer,
    kind: 'xlsx' | 'csv',
    user?: AuthUser,
  ) {
    const sheet = await readSheet(buffer, kind, imp.columns);
    const ctx = await imp.prepare(this.prisma, user);
    const rows: ParsedRow[] = sheet.rows.map((r) => imp.validateRow(ctx, r.values, r.rowNo));
    imp.crossValidate?.(ctx, rows);

    // unknown city spellings get a "did you mean" suggestion from the alias/trigram index
    const unknown = rows.flatMap((r) =>
      r.issues
        .filter((i) => i.code === 'LOCATION_NOT_FOUND')
        .map((i) => String(i.params?.['value'] ?? '')),
    );
    if (unknown.length) {
      const suggestions = await this.locations.suggest(unknown);
      for (const r of rows)
        for (const i of r.issues)
          if (i.code === 'LOCATION_NOT_FOUND') {
            const s = suggestions.get(String(i.params?.['value'] ?? ''));
            if (s) i.params = { ...i.params, suggestion: s };
          }
    }
    return { ctx, rows };
  }

  private summarise(rows: ParsedRow[], columns: string[], originalName: string): BatchSummary {
    const issues: StoredIssue[] = [];
    const warnings: StoredIssue[] = [];
    for (const r of rows) {
      for (const i of r.issues) issues.push({ row: r.rowNo, ...i });
      for (const w of r.warnings) warnings.push({ row: r.rowNo, ...w });
    }
    const status = rows.map(rowStatus);
    const errorRows = rows.filter((r) => rowStatus(r) === 'ERROR');
    const preview = [...errorRows, ...rows.filter((r) => rowStatus(r) !== 'ERROR')]
      .slice(0, BATCH_PREVIEW_ROWS)
      .sort((a, b) => a.rowNo - b.rowNo);
    return {
      originalName,
      columns,
      counts: {
        total: rows.length,
        valid: status.filter((s) => s === 'VALID').length,
        duplicates: status.filter((s) => s === 'DUPLICATE').length,
        errors: errorRows.length,
        warnings: warnings.length,
      },
      preview: preview.map((r) => ({
        row: r.rowNo,
        status: rowStatus(r),
        values: r.raw,
        duplicateOf: r.duplicateOf,
      })),
      errors: issues.slice(0, 5000),
      warnings: warnings.slice(0, 500),
    };
  }

  /** Error workbook: the original rows plus row number, error and fix hint in English and Hindi (US-M15-02). */
  private async errorWorkbook(imp: Importer<any, any>, rows: ParsedRow[]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Errors');
    ws.addRow([
      'row',
      ...imp.columns.map((c) => c.key),
      'error_en',
      'error_hi',
      'fix_hint_en',
      'fix_hint_hi',
    ]).font = { bold: true };
    for (const r of rows.filter((x) => x.issues.length)) {
      const en = r.issues.map((i) => this.messageOf(i, 'en'));
      const hi = r.issues.map((i) => this.messageOf(i, 'hi'));
      ws.addRow([
        r.rowNo,
        ...imp.columns.map((c) => safeCell(r.raw[c.key] ?? '')),
        en.map((m) => m.message).join('\n'),
        hi.map((m) => m.message).join('\n'),
        en.map((m) => m.hint).join('\n'),
        hi.map((m) => m.hint).join('\n'),
      ]);
    }
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.columns.forEach((c) => (c.width = 24));
    return toBuffer(wb);
  }

  // ------------------------------------------------------------------ upload -> preview
  async upload(
    type: string,
    file: Express.Multer.File | undefined,
    dto: UploadImportDto,
    user: AuthUser,
  ) {
    const imp = this.importer(type, user);
    if (!file)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'file', code: 'REQUIRED' }],
      });
    if (file.size > IMPORT_MAX_BYTES) throw new AppException('FILE_TOO_LARGE', { maxMb: 10 });
    const name = file.originalname ?? 'upload';
    const lower = name.toLowerCase();
    const ext = lower.endsWith('.csv') ? 'csv' : lower.endsWith('.xlsx') ? 'xlsx' : null;
    const kind = sniffKind(file.buffer);
    if (!ext || !kind || kind !== ext)
      throw new AppException('FILE_TYPE_NOT_ALLOWED', { allowed: '.xlsx, .csv' });

    // load order: "Load X first" unless an admin overrides with a reason (audited in the batch summary)
    const missing: string[] = [];
    for (const p of imp.prerequisites)
      if (!(await p.satisfied(this.prisma))) missing.push(p.missing);
    if (missing.length && !dto.skipPrerequisiteReason)
      throw new AppException('IMPORT_PREREQUISITE_MISSING', { missing: missing.join(', ') });

    const { rows } = await this.validate(imp, file.buffer, kind, user);
    const summary = this.summarise(
      rows,
      imp.columns.map((c) => c.key),
      name,
    );
    if (missing.length) summary.prerequisitesSkipped = dto.skipPrerequisiteReason;

    const stored = await this.store.save({
      buffer: file.buffer,
      fileName: name,
      ext: kind,
      mime: MIME[kind],
      kind: 'IMPORT',
      entityType: 'ImportBatch',
      createdBy: user.id,
    });
    const sameFile = await this.prisma.importBatch.findFirst({
      where: { type: imp.batchType, status: 'COMMITTED', file: { sha256: stored.sha256 } },
      select: { id: true, committedAt: true },
    });
    if (sameFile)
      summary.sameFileCommittedBefore = {
        batchId: sameFile.id,
        committedAt: sameFile.committedAt?.toISOString() ?? null,
      };

    let errorFileId: string | undefined;
    if (summary.counts.errors) {
      const err = await this.store.save({
        buffer: await this.errorWorkbook(imp, rows),
        fileName: `errors-${imp.type}.xlsx`,
        ext: 'xlsx',
        mime: MIME.xlsx,
        kind: 'IMPORT',
        entityType: 'ImportBatch',
        createdBy: user.id,
      });
      errorFileId = err.id;
    }
    const batch = await this.prisma.audited.importBatch.create({
      data: {
        type: imp.batchType,
        fileId: stored.id,
        status: 'VALIDATED',
        totalRows: summary.counts.total,
        validRows: summary.counts.valid,
        errorRows: summary.counts.errors,
        errorFileId,
        uploadedById: user.id,
        summary: summary as unknown as Prisma.InputJsonValue,
        createdBy: user.id,
      },
    });
    return this.view(batch.id, user);
  }

  // ------------------------------------------------------------------ read
  private async load(id: string, user: AuthUser) {
    const b = await this.prisma.importBatch.findUnique({
      where: { id },
      include: { file: { select: { fileName: true, sha256: true } } },
    });
    if (!b) throw new AppException('NOT_FOUND');
    await assertImportBatchVisible(this.prisma, user, b.uploadedById);
    return b;
  }

  private impOfBatch(type: string): Importer<any, any> {
    const imp = IMPORTERS.find((i) => i.batchType === type);
    if (!imp) throw new AppException('NOT_FOUND');
    return imp;
  }

  async view(id: string, user: AuthUser) {
    const b = await this.load(id, user);
    const imp = this.impOfBatch(b.type);
    if (!user.permissions.has(imp.permission)) throw new AppException('NOT_FOUND');
    const lang: Lang = user.language;
    const s = (b.summary ?? {}) as unknown as BatchSummary;
    return {
      id: b.id,
      type: imp.type,
      status: b.status,
      fileName: b.file.fileName,
      totalRows: b.totalRows,
      validRows: b.validRows,
      errorRows: b.errorRows,
      duplicateRows: s.counts?.duplicates ?? 0,
      warningCount: s.counts?.warnings ?? 0,
      errorFileId: b.errorFileId,
      canApprove: (b.status === 'VALIDATED' || b.status === 'FAILED') && b.errorRows === 0,
      uploadedById: b.uploadedById,
      approvedById: b.approvedById,
      committedAt: b.committedAt,
      createdAt: b.createdAt,
      sameFileCommittedBefore: s.sameFileCommittedBefore ?? null,
      prerequisitesSkipped: s.prerequisitesSkipped ?? null,
      result: s.result ?? null,
      failure: s.failure ?? null,
      columns: s.columns ?? [],
      preview: s.preview ?? [],
      errors: (s.errors ?? [])
        .slice(0, BATCH_PREVIEW_ROWS)
        .map((e) => ({ ...e, ...this.messageOf(e, lang) })),
      warnings: (s.warnings ?? [])
        .slice(0, BATCH_PREVIEW_ROWS)
        .map((e) => ({ ...e, ...this.messageOf(e, lang) })),
    };
  }

  async history(q: ImportListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const allowed = IMPORTERS.filter((i) => user.permissions.has(i.permission)).map(
      (i) => i.batchType,
    );
    const wanted = q.type ? this.byType.get(q.type)?.batchType : undefined;
    const where: Prisma.ImportBatchWhereInput = {
      type: wanted ? (allowed.includes(wanted) ? wanted : '__none__') : { in: allowed },
      ...(q.status ? { status: q.status } : {}),
      ...importBatchScope(user),
    };
    const orderBy = parseSort(q.sort, ['createdAt', 'status'], [{ createdAt: 'desc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.importBatch.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        select: {
          id: true,
          type: true,
          status: true,
          totalRows: true,
          validRows: true,
          errorRows: true,
          errorFileId: true,
          committedAt: true,
          createdAt: true,
          uploadedById: true,
          file: { select: { fileName: true } },
        },
      }),
      this.prisma.importBatch.count({ where }),
    ]);
    return toPage(
      rows.map(({ file, type, ...r }) => ({
        ...r,
        type: IMPORTERS.find((i) => i.batchType === type)?.type ?? type,
        fileName: file.fileName,
      })),
      total,
      q,
    );
  }

  async errorFile(id: string, user: AuthUser) {
    const b = await this.load(id, user);
    const imp = this.impOfBatch(b.type);
    if (!user.permissions.has(imp.permission) || !b.errorFileId)
      throw new AppException('NOT_FOUND');
    const f = await this.store.read(b.errorFileId);
    return { ...f, mime: MIME.xlsx };
  }

  // ------------------------------------------------------------------ approve / reject
  /** Approve = one transaction for every row, the audit trail and the batch status (US-M15-02). */
  async approve(id: string, dto: ApproveImportDto, user: AuthUser) {
    const batch = await this.load(id, user);
    const imp = this.impOfBatch(batch.type);
    if (!user.permissions.has(imp.permission)) throw new AppException('NOT_FOUND');
    if (batch.errorRows > 0)
      throw new AppException('IMPORT_HAS_ERRORS', { errors: batch.errorRows });

    const claim = await this.prisma.importBatch.updateMany({
      where: { id, status: { in: ['VALIDATED', 'FAILED'] }, errorRows: 0 },
      data: { status: 'APPROVED', approvedById: user.id },
    });
    if (!claim.count) throw new AppException('INVALID_STATE_TRANSITION', { status: batch.status });

    const onDuplicate = dto.onDuplicate ?? 'skip';
    const stored = await this.store.read(batch.fileId);
    const kind = sniffKind(stored.buffer) as 'xlsx' | 'csv';
    try {
      // validate again at commit time: the masters may have changed since the preview
      const { ctx, rows } = await this.validate(imp, stored.buffer, kind, user);
      const errors = rows.filter((r) => r.issues.length);
      if (errors.length) {
        const summary = this.summarise(
          rows,
          imp.columns.map((c) => c.key),
          batch.file.fileName,
        );
        await this.prisma.importBatch.update({
          where: { id },
          data: {
            status: 'VALIDATED',
            errorRows: errors.length,
            validRows: summary.counts.valid,
            summary: summary as unknown as Prisma.InputJsonValue,
          },
        });
        throw new AppException('IMPORT_HAS_ERRORS', { errors: errors.length });
      }
      const actx = readAuditContext(this.cls);
      await this.prisma.$transaction(
        async (tx) => {
          const r = await imp.commit(tx, ctx, rows, { onDuplicate, actorId: user.id, batchId: id });
          if (r.audit.length) {
            await tx.auditLog.createMany({
              data: r.audit.map((a) => ({
                actorId: user.id,
                actorRole: actx.actorRole ?? null,
                action: a.action,
                entity: a.entity,
                entityId: a.entityId,
                before: snapshot(a.before),
                after: snapshot(a.after),
                reason: `Import ${id}`,
                ip: actx.ip?.slice(0, 45) ?? null,
                device: actx.device?.slice(0, 120) ?? null,
                requestId: actx.requestId?.slice(0, 40) ?? null,
              })),
            });
          }
          const prev = (batch.summary ?? {}) as unknown as BatchSummary;
          const summary: BatchSummary = {
            ...prev,
            result: { created: r.created, updated: r.updated, skipped: r.skipped, onDuplicate },
          };
          await tx.importBatch.update({
            where: { id },
            data: {
              status: 'COMMITTED',
              committedAt: new Date(),
              summary: summary as unknown as Prisma.InputJsonValue,
            },
          });
          await this.audit.record(
            {
              action: 'APPROVE',
              entity: 'ImportBatch',
              entityId: id,
              after: { type: imp.type, ...summary.result, rows: rows.length },
            },
            tx,
          );
        },
        { timeout: 300_000, maxWait: 10_000 },
      );
    } catch (e) {
      if (!(e instanceof AppException)) {
        const prev = (batch.summary ?? {}) as unknown as BatchSummary;
        await this.prisma.importBatch.update({
          where: { id },
          data: {
            status: 'FAILED',
            summary: {
              ...prev,
              failure: e instanceof Error ? e.message.slice(0, 500) : 'failed',
            } as unknown as Prisma.InputJsonValue,
          },
        });
        await this.audit.record({
          action: 'UPDATE',
          entity: 'ImportBatch',
          entityId: id,
          after: { status: 'FAILED' },
        });
      }
      throw e;
    }
    return this.view(id, user);
  }

  async reject(id: string, user: AuthUser) {
    const batch = await this.load(id, user);
    const imp = this.impOfBatch(batch.type);
    if (!user.permissions.has(imp.permission)) throw new AppException('NOT_FOUND');
    const claim = await this.prisma.importBatch.updateMany({
      where: { id, status: { in: ['UPLOADED', 'VALIDATED', 'FAILED'] } },
      data: { status: 'REJECTED' },
    });
    if (!claim.count) throw new AppException('INVALID_STATE_TRANSITION', { status: batch.status });
    await this.audit.record({
      action: 'REJECT',
      entity: 'ImportBatch',
      entityId: id,
      before: { status: batch.status },
      after: { status: 'REJECTED' },
    });
    return this.view(id, user);
  }
}
