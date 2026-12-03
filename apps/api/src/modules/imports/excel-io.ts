import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { AppException } from '../../common/exceptions/app.exception';
import { IMPORT_MAX_ROWS, ImportColumn } from './import.types';

export interface RawSheet {
  headers: string[];
  rows: { rowNo: number; values: Record<string, string> }[];
}

const normHeader = (h: string): string =>
  h
    .replace(/^\uFEFF/, '')
    .replace(/\*/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

/** Cell -> plain trimmed text (numbers, dates, rich text, hyperlinks and formula results included). */
export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    const v = value as unknown as Record<string, unknown>;
    if (Array.isArray(v['richText']))
      return (v['richText'] as { text: string }[])
        .map((t) => t.text)
        .join('')
        .trim();
    if ('result' in v) return cellText(v['result'] as ExcelJS.CellValue);
    if (typeof v['text'] === 'string') return v['text'].trim();
    if ('error' in v) return '';
    return '';
  }
  return String(value).trim();
}

/** Formula-injection guard for any string written to a cell (M15 US-M15-04). */
export function safeCell(value: unknown): unknown {
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

export function sniffKind(buffer: Buffer): 'xlsx' | 'csv' | null {
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  )
    return 'xlsx';
  // CSV: no NUL bytes in the first 8 KB and valid UTF-8 text
  const head = buffer.subarray(0, 8192);
  if (head.includes(0)) return null;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(
      head.subarray(0, head.length - 3 < 0 ? head.length : head.length - 3),
    );
  } catch {
    return null;
  }
  return 'csv';
}

/**
 * Reads the first sheet (or the one called Data) of an .xlsx, or a UTF-8 .csv. The header row is the first non-empty
 * row; blank rows are skipped; row numbers match what the user sees in Excel.
 */
export async function readSheet(
  buffer: Buffer,
  kind: 'xlsx' | 'csv',
  columns: readonly ImportColumn[],
): Promise<RawSheet> {
  const wb = new ExcelJS.Workbook();
  let ws: ExcelJS.Worksheet | undefined;
  try {
    if (kind === 'csv') ws = await wb.csv.read(Readable.from(buffer));
    else {
      await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      ws = wb.getWorksheet('Data') ?? wb.worksheets[0];
    }
  } catch {
    throw new AppException('IMPORT_FILE_INVALID');
  }
  if (!ws) throw new AppException('IMPORT_FILE_INVALID');

  let headerRowNo = 0;
  const headers: string[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNo) => {
    if (headerRowNo) return;
    headerRowNo = rowNo;
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      headers[col - 1] = normHeader(cellText(cell.value));
    });
  });
  if (!headerRowNo) throw new AppException('IMPORT_FILE_INVALID');

  const known = new Set(columns.map((c) => c.key));
  const missing = columns.filter((c) => c.required && !headers.includes(c.key)).map((c) => c.key);
  if (missing.length)
    throw new AppException(
      'IMPORT_FILE_INVALID',
      { missing: missing.join(', ') },
      {
        errors: missing.map((m) => ({ field: m, code: 'REQUIRED' })),
      },
    );

  const rows: RawSheet['rows'] = [];
  for (let n = headerRowNo + 1; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    const values: Record<string, string> = {};
    let any = false;
    headers.forEach((h, i) => {
      if (!h || !known.has(h)) return;
      const text = cellText(row.getCell(i + 1).value);
      values[h] = text;
      if (text) any = true;
    });
    if (!any) continue;
    if (rows.length >= IMPORT_MAX_ROWS)
      throw new AppException('FILE_TOO_LARGE', { maxRows: IMPORT_MAX_ROWS });
    rows.push({ rowNo: n, values });
  }
  return { headers: headers.filter(Boolean), rows };
}

export async function toBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export { ExcelJS };
