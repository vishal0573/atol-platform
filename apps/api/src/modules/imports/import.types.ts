import type { Prisma } from '@prisma/client';
import type { PermissionCode } from '@atol/shared';
import type { AuthUser } from '../../common/auth-user';
import type { PrismaService } from '../../common/prisma/prisma.service';

/** Limits (docs M15 US-M15-01 and api spec 4): 10 MB or 20,000 rows. */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 20_000;

export interface ImportColumn {
  /** machine key, also the header text in the template (snake_case) */
  key: string;
  required: boolean;
  /** example value shown in the template's Example sheet */
  example: string;
  /** allowed values listed in the template (enums) */
  allowed?: readonly string[];
}

export interface RowIssue {
  column?: string;
  /** key in `import.row.*` / `import.hint.*` */
  code: string;
  params?: Record<string, unknown>;
}

export type RowStatus = 'VALID' | 'DUPLICATE' | 'ERROR';

export interface ParsedRow<T = unknown> {
  rowNo: number;
  raw: Record<string, string>;
  issues: RowIssue[];
  warnings: RowIssue[];
  /** Normalised data, present when the row has no issues */
  data?: T;
  /** Set when the row matches an existing record (mobile, GSTIN, code, name+state ...) */
  duplicateOf?: { id: string; label: string };
}

export const rowStatus = (r: ParsedRow): RowStatus =>
  r.issues.length ? 'ERROR' : r.duplicateOf ? 'DUPLICATE' : 'VALID';

export type OnDuplicate = 'skip' | 'update';

/** One audit entry per row written by a commit (inserted in the same transaction). */
export interface AuditItem {
  action: 'CREATE' | 'UPDATE';
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export interface CommitResult {
  created: number;
  updated: number;
  skipped: number;
  audit: AuditItem[];
}

export interface CommitOptions {
  onDuplicate: OnDuplicate;
  actorId: string;
  /** The batch being committed (importers that tag the rows they write). */
  batchId?: string;
}

export interface Prerequisite {
  /** shown in "Load {missing} first" */
  missing: string;
  /** true when the prerequisite data exists */
  satisfied: (prisma: PrismaService) => Promise<boolean>;
}

/**
 * One importable master. Validation is synchronous per row against data preloaded in `prepare()`, so 20,000 rows
 * do not mean 20,000 queries. Commit runs inside the caller's transaction.
 */
export interface Importer<T = unknown, Ctx = unknown> {
  /** URL slug, e.g. 'locations' */
  type: string;
  /** ImportBatch.type, e.g. 'LOCATIONS' */
  batchType: string;
  /** Needed on top of import.run (US-M15-01 AC4: masters you cannot import are not listed) */
  permission: PermissionCode;
  /** Position in the documented load order (M02 US-M02-11) */
  loadOrder: number;
  columns: readonly ImportColumn[];
  prerequisites: readonly Prerequisite[];
  /** `user` is the uploader / approver (importers whose rows depend on who imports, e.g. quotes). */
  prepare(prisma: PrismaService, user?: AuthUser): Promise<Ctx>;
  validateRow(ctx: Ctx, raw: Record<string, string>, rowNo: number): ParsedRow<T>;
  /** Whole-file checks after every row is validated (reporting loops ...) */
  crossValidate?(ctx: Ctx, rows: ParsedRow<T>[]): void;
  /** Unknown-city suggestions etc. for error rows, computed once after validation */
  enrich?(prisma: PrismaService, rows: ParsedRow<T>[]): Promise<void>;
  commit(
    tx: Prisma.TransactionClient,
    ctx: Ctx,
    rows: ParsedRow<T>[],
    options: CommitOptions,
  ): Promise<CommitResult>;
}

export const BATCH_PREVIEW_ROWS = 50;
