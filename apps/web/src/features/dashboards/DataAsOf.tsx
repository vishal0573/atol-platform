import { ClockCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import type { Freshness } from './api';

/** Older than this many minutes the figures are flagged as possibly out of date (views refresh every 15 minutes). */
export const STALE_MINUTES = 30;

/** "Data as of ..." with an icon and a text warning when stale (never colour alone). */
export function DataAsOf({ at, never }: { at: string | null | undefined; never?: boolean }) {
  const { t } = useTranslation();
  if (!at && !never) return null;
  const stale = !at || Date.now() - new Date(at).getTime() > STALE_MINUTES * 60_000;
  return (
    <Typography.Text type="secondary" data-testid="data-as-of" style={{ fontSize: 13 }}>
      {stale ? (
        <WarningOutlined style={{ color: statusColours.amber.solid, marginInlineEnd: 6 }} />
      ) : (
        <ClockCircleOutlined style={{ marginInlineEnd: 6 }} />
      )}
      {at ? t('dashboards.as_of', { at: formatDateTime(at) }) : t('dashboards.not_refreshed')}
      {at && stale ? ` · ${t('dashboards.stale')}` : ''}
    </Typography.Text>
  );
}

/** The oldest refresh of the views behind a report (the figures are only as fresh as the stalest one). */
export function oldestRefresh(f: Freshness[] | undefined): { at: string | null; never: boolean } {
  if (!f?.length) return { at: null, never: false };
  if (f.some((x) => !x.refreshedAt)) return { at: null, never: true };
  const at = f.map((x) => x.refreshedAt as string).sort()[0] ?? null;
  return { at, never: false };
}
