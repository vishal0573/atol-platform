import { Writable } from 'node:stream';
import { ExcelJS, readSheet, safeCell } from '../imports/excel-io';
import type { ImportColumn } from '../imports/import.types';

export type CsvRow = Record<string, string | number | null | undefined>;

/** UTF-8 CSV with a header row, cells guarded against formula injection (strings only; numbers stay numbers). */
export async function writeCsv(columns: readonly string[], rows: CsvRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('data');
  ws.addRow([...columns]);
  for (const r of rows) ws.addRow(columns.map((c) => safeCell(r[c] ?? '')));
  const chunks: Buffer[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _enc, cb) {
      chunks.push(chunk);
      cb();
    },
  });
  await wb.csv.write(sink, { formatterOptions: { delimiter: ',', quoteHeaders: false } });
  return Buffer.concat(chunks);
}

export interface ParsedCsv {
  rows: { rowNo: number; values: Record<string, string> }[];
  headers: string[];
}

/** Reads a legacy CSV. `required` columns must be present in the header (else IMPORT_FILE_INVALID, nothing is applied). */
export function readCsv(buffer: Buffer, columns: readonly string[], required: readonly string[]) {
  const defs: ImportColumn[] = columns.map((key) => ({
    key,
    required: required.includes(key),
    example: '',
  }));
  return readSheet(buffer, 'csv', defs) as Promise<ParsedCsv>;
}
