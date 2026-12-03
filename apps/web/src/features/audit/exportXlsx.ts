import { formatDateTime } from '@/lib/dates';
import { formatValue, type AuditEntry } from './api';

export interface ExportLabels {
  headers: string[];
  restricted: string;
  yes: string;
  no: string;
  sheet: string;
}

/**
 * One spreadsheet row per changed field (an entry without a field diff gets one row). Masked fields
 * carry no values: they are exported as the "restricted" label, never the data.
 */
export function buildAuditRows(entries: AuditEntry[], labels: ExportLabels): string[][] {
  const rows: string[][] = [];
  for (const e of entries) {
    const base = [
      formatDateTime(e.at),
      e.actorRole ?? '',
      e.actorId ?? '',
      e.action,
      e.entity,
      e.entityId ?? '',
      e.branchId ?? '',
      e.reason ?? '',
    ];
    if (e.diff.length === 0) rows.push([...base, '', '', '']);
    for (const d of e.diff) {
      rows.push([
        ...base,
        d.field,
        d.masked ? labels.restricted : formatValue(d.before, labels.yes, labels.no),
        d.masked ? labels.restricted : formatValue(d.after, labels.yes, labels.no),
      ]);
    }
  }
  return rows;
}

/** Excel via exceljs (package catalog), loaded only when the user exports. */
export async function downloadAuditXlsx(
  entries: AuditEntry[],
  labels: ExportLabels,
  filename: string,
): Promise<void> {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  const ws = wb.addWorksheet(labels.sheet);
  ws.addRow(labels.headers).font = { bold: true };
  buildAuditRows(entries, labels).forEach((r) => ws.addRow(r));
  ws.columns.forEach((c, i) => {
    c.width = [20, 14, 38, 16, 18, 38, 38, 30, 22, 30, 30][i] ?? 20;
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
