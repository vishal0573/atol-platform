import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  MinusOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { DatePicker, Select, Tag, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { ListToolbar } from '@/components/ListToolbar';
import { formatDate, formatMonthYear, pickerDateFormat } from '@/lib/dates';
import { currentLanguage } from '@/i18n';
import { neutral, seriesBlue, statusColours } from '@/theme';
import type { PeriodParams, PeriodRef, SnapshotPeriod, Trend } from './api';

export const fmtScore = (v: number | null | undefined) =>
  v === null || v === undefined ? '\u2014' : (Math.round(v * 10) / 10).toFixed(1);

const PERIODS: SnapshotPeriod[] = ['MONTH', 'WEEK', 'DAY'];

export function periodFromUrl(v: Record<string, string>): PeriodParams {
  const type = (PERIODS as string[]).includes(v['periodType'] ?? '')
    ? (v['periodType'] as SnapshotPeriod)
    : 'MONTH';
  return { periodType: type, periodStart: v['periodStart'] || undefined };
}

/** Period of the score: month (default), week or day, then which one. Both live in the URL. */
export function ScorePeriodFilter({
  value,
  onChange,
  children,
  action,
}: {
  value: PeriodParams;
  onChange: (patch: Record<string, string | undefined>) => void;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const type = value.periodType ?? 'MONTH';
  const picker = type === 'MONTH' ? 'month' : type === 'WEEK' ? 'week' : 'date';
  const selected: Dayjs | null = value.periodStart ? dayjs(value.periodStart) : null;
  return (
    <ListToolbar action={action}>
      <Select
        value={type}
        style={{ width: 160 }}
        aria-label={t('scorecards.filter.period_type')}
        onChange={(p: SnapshotPeriod) => onChange({ periodType: p, periodStart: undefined })}
        options={PERIODS.map((p) => ({ value: p, label: t(`scorecards.period.${p}`) }))}
      />
      <DatePicker
        picker={picker}
        value={selected}
        allowClear
        placeholder={t('scorecards.filter.current_period')}
        aria-label={t('scorecards.filter.period_start')}
        format={picker === 'month' ? (d) => formatMonthYear(d.format('YYYY-MM')) : pickerDateFormat}
        disabledDate={(d) => d.isAfter(dayjs(), 'day')}
        onChange={(d) =>
          onChange({
            periodStart: d
              ? (picker === 'week' ? d.startOf('week').add(1, 'day') : d).format('YYYY-MM-DD')
              : undefined,
          })
        }
      />
      {children}
    </ListToolbar>
  );
}

export function periodText(p: PeriodRef | undefined): string {
  if (!p) return '';
  if (p.type === 'MONTH') return formatMonthYear(p.start.slice(0, 7), currentLanguage());
  return p.start === p.end ? formatDate(p.start) : `${formatDate(p.start)} - ${formatDate(p.end)}`;
}

/** Trend arrow with words and the previous score: never the colour alone. */
export function TrendCell({ trend, previous }: { trend: Trend; previous: number | null }) {
  const { t } = useTranslation();
  if (trend === 'none') return <Typography.Text type="secondary">{'\u2014'}</Typography.Text>;
  const icon =
    trend === 'up' ? (
      <ArrowUpOutlined style={{ color: statusColours.green.solid }} />
    ) : trend === 'down' ? (
      <ArrowDownOutlined style={{ color: statusColours.red.solid }} />
    ) : (
      <MinusOutlined style={{ color: neutral.grey600 }} />
    );
  return (
    <span data-testid={`trend-${trend}`} data-trend={trend}>
      {icon} {t(`scorecards.trend.${trend}`)}
      {previous !== null && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {' '}
          ({t('scorecards.trend.was', { score: fmtScore(previous) })})
        </Typography.Text>
      )}
    </span>
  );
}

/** Score as a number with a thin bar (graphic, not text) so a column of scores can be compared at a glance. */
export function ScoreBar({ score }: { score: number | null }) {
  if (score === null) return <>{'\u2014'}</>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <strong style={{ minWidth: 40 }}>{fmtScore(score)}</strong>
      <span
        aria-hidden
        style={{ width: 100, height: 8, borderRadius: 4, background: neutral.grey100 }}
      >
        <span
          style={{
            display: 'block',
            width: `${Math.max(0, Math.min(100, score))}%`,
            height: 8,
            borderRadius: 4,
            background: seriesBlue,
          }}
        />
      </span>
    </span>
  );
}

/** "No activity": a subject with no work in the period has no score and no rank (D-56). */
export function NoActivityTag() {
  const { t } = useTranslation();
  const c = statusColours.grey;
  return (
    <Tag
      icon={<StopOutlined style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
      data-testid="no-activity"
    >
      {t('scorecards.no_activity')}
    </Tag>
  );
}

export function LowSampleTag() {
  const { t } = useTranslation();
  const c = statusColours.amber;
  return (
    <Tag
      icon={<WarningOutlined style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
      data-testid="low-sample"
    >
      {t('scorecards.low_sample')}
    </Tag>
  );
}

export function RankText({ rank }: { rank: number | null }) {
  const { t } = useTranslation();
  return rank === null ? (
    <Typography.Text type="secondary">{t('scorecards.not_ranked')}</Typography.Text>
  ) : (
    <strong>{`#${rank}`}</strong>
  );
}
