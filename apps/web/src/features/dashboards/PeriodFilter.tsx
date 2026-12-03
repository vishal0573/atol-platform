import { ReloadOutlined } from '@ant-design/icons';
import { Button, DatePicker, Select, Tooltip } from 'antd';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ListToolbar } from '@/components/ListToolbar';
import { BranchSelect } from '@/features/supply/ui';
import { pickerDateFormat } from '@/lib/dates';
import { PERIOD_PRESETS, type PeriodParams, type PeriodPreset } from './api';

export function periodFromUrl(v: Record<string, string>): PeriodParams {
  const preset = (PERIOD_PRESETS as readonly string[]).includes(v['period'] ?? '')
    ? (v['period'] as PeriodPreset)
    : v['from']
      ? 'custom'
      : 'mtd';
  return {
    period: preset,
    ...(preset === 'custom' ? { from: v['from'], to: v['to'] } : {}),
    branchId: v['branchId'] || undefined,
  };
}

/**
 * One filter row above the charts (dataviz: scopes everything below it): presets first, custom range behind them,
 * optional branch and group-by, plus a reload button. Every value lives in the URL.
 */
export function PeriodFilter({
  value,
  onChange,
  showBranch = true,
  extra,
  onReload,
  reloading,
  action,
}: {
  value: PeriodParams;
  onChange: (patch: Record<string, string | undefined>) => void;
  showBranch?: boolean;
  extra?: ReactNode;
  onReload?: () => void;
  reloading?: boolean;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const preset = value.period ?? 'mtd';
  return (
    <ListToolbar action={action}>
      <Select
        value={preset}
        style={{ width: 200 }}
        aria-label={t('dashboards.filter.period')}
        onChange={(p: PeriodPreset) =>
          onChange({
            period: p,
            from:
              p === 'custom'
                ? (value.from ?? dayjs().startOf('month').format('YYYY-MM-DD'))
                : undefined,
            to: p === 'custom' ? (value.to ?? dayjs().format('YYYY-MM-DD')) : undefined,
          })
        }
        options={PERIOD_PRESETS.map((p) => ({ value: p, label: t(`dashboards.period.${p}`) }))}
      />
      {preset === 'custom' && (
        <DatePicker.RangePicker
          allowClear={false}
          format={pickerDateFormat}
          aria-label={t('dashboards.filter.range')}
          value={[dayjs(value.from), dayjs(value.to)]}
          onChange={(r) =>
            r?.[0] &&
            r[1] &&
            onChange({
              period: 'custom',
              from: r[0].format('YYYY-MM-DD'),
              to: r[1].format('YYYY-MM-DD'),
            })
          }
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
        />
      )}
      {showBranch && (
        <div style={{ width: 200 }}>
          <BranchSelect
            value={value.branchId}
            onChange={(v) => onChange({ branchId: v })}
            placeholder={t('dashboards.filter.all_branches')}
            ariaLabel={t('dashboards.filter.branch')}
          />
        </div>
      )}
      {extra}
      {onReload && (
        <Tooltip title={t('dashboards.reload')}>
          <Button
            icon={<ReloadOutlined />}
            onClick={onReload}
            loading={reloading}
            aria-label={t('dashboards.reload')}
          />
        </Tooltip>
      )}
    </ListToolbar>
  );
}
