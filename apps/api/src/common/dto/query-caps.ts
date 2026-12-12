/**
 * Hard row caps for queries that are not paginated (audit item: unbounded findMany).
 * Nothing user-facing may read an unbounded table: a detail sub-list or small admin list uses
 * `LIST_CAP`, a report/board/export that legitimately aggregates many rows uses `REPORT_ROW_CAP`.
 * Paginated endpoints use `toSkipTake` (pageSize max 100, doc 03 section 2) instead.
 */
export const LIST_CAP = 1000;
export const REPORT_ROW_CAP = 50_000;
