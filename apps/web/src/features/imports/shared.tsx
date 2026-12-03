import { CheckCircleOutlined, CloseCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StatusChip } from '@/components/StatusChip';
import type { ImportStatus, PreviewRow, RowIssue } from './api';

/** Dates follow the product rule: Latin month names in both languages, 12-hour clock. */
export const formatWhen = (iso: string | null | undefined): string =>
  iso ? dayjs(iso).locale('en').format('DD-MMM-YYYY, h:mm a') : '';

export function ImportStatusChip({ status }: { status: ImportStatus }) {
  return (
    <StatusChip entity="import_sync_job" status={status.toLowerCase() as Lowercase<ImportStatus>} />
  );
}

const flat = (params: Record<string, unknown> | undefined): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(params ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v]),
  );

/** Problem text in the UI language: our own text per code, the API's wording as fallback. */
export function issueMessage(t: TFunction, i: RowIssue): string {
  return t(`imports.row.${i.code.toLowerCase()}`, {
    ...flat(i.params),
    column: i.column ?? '',
    defaultValue: i.message,
  });
}

/** Fix hint; location typos get the "did you mean" form when the API found a close match. */
export function issueHint(t: TFunction, i: RowIssue): string {
  const suggest = i.code === 'LOCATION_NOT_FOUND' && i.params?.['suggestion'];
  const code = suggest ? 'location_not_found_suggest' : i.code.toLowerCase();
  return t(`imports.hint.${code}`, {
    ...flat(i.params),
    column: i.column ?? '',
    defaultValue: i.hint,
  });
}

export function RowStatusTag({ status }: { status: PreviewRow['status'] }) {
  const { t } = useTranslation();
  const map = {
    VALID: { color: 'success', icon: <CheckCircleOutlined /> },
    DUPLICATE: { color: 'warning', icon: <WarningOutlined /> },
    ERROR: { color: 'error', icon: <CloseCircleOutlined /> },
  } as const;
  const m = map[status];
  return (
    <Tag color={m.color} icon={m.icon}>
      {t(`imports.row_status.${status.toLowerCase()}`)}
    </Tag>
  );
}
