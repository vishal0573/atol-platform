import { ArrowDownOutlined, ArrowUpOutlined, SettingOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Descriptions, InputNumber, Segmented, Switch, Tag, Typography } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { PhaseTag, useFlagLock } from '@/features/flags/FlagLock';
import { FormDrawer } from '@/features/masters/shared';
import { ChangeNotice, OrgChangeHost, savedToast, useSubmitLabel } from '@/features/org/orgWrite';
import { RoleSelect } from '@/features/schedules/RoleSelect';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate } from '@/lib/dates';
import { fullInr } from '@/lib/money';
import { statusColours } from '@/theme';
import {
  useSaveTrendConfig,
  useTrendAlerts,
  useTrendConfig,
  type TrendAlert,
  type TrendConfig,
} from './api';
import { useState } from 'react';

const DAYS = [7, 30, 90];

const intIn = (min: number, max: number) =>
  z
    .union([z.number(), z.string(), z.null()])
    .transform((v) => (v === '' || v === null ? NaN : Number(v)))
    .pipe(
      z
        .number({ invalid_type_error: 'val.required' })
        .int('val.integer')
        .min(min, vmsg('val.min', { min }))
        .max(max, vmsg('val.max', { max })),
    );

/** Trend alert settings: threshold 1 to 100 percent, windows in days, minimum sample, roles to notify (D-59). */
export const trendConfigSchema = z.object({
  enabled: z.boolean(),
  thresholdPct: intIn(1, 100),
  windowDays: intIn(7, 90),
  baselineDays: intIn(30, 365),
  minSamples: intIn(1, 100),
  roles: z.array(z.string().trim().min(1)).max(20, vmsg('val.max_items', { n: 20 })),
});
type CfgIn = z.input<typeof trendConfigSchema>;
type CfgOut = z.output<typeof trendConfigSchema>;

function ConfigForm({
  cfg,
  onDone,
  setDirty,
}: {
  cfg: TrendConfig;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSaveTrendConfig();
  const lock = useFlagLock('analytics.trendAlerts', 'enabled');
  const form = useZodForm(trendConfigSchema, cfg);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const num = (name: keyof CfgIn, label: string, hint?: string) => (
    <FormField<CfgIn>
      name={name}
      label={label}
      extra={hint}
      render={(f, invalid, id) => (
        <InputNumber
          id={id}
          style={{ width: '100%' }}
          precision={0}
          status={invalid ? 'error' : undefined}
          value={typeof f.value === 'number' ? f.value : null}
          onChange={(n) => f.onChange(n)}
          onBlur={f.onBlur}
        />
      )}
    />
  );
  return (
    <Form<CfgIn, CfgOut>
      name="trend-config"
      form={form}
      guardUnsaved={false}
      submitLabel={useSubmitLabel(t('common.button.save'), 'analytics.config')}
      extra={<Button onClick={onDone}>{t('common.button.cancel')}</Button>}
      onSubmit={async (v) => {
        const res = await save.mutateAsync(v);
        if (res.sent === false) return; // the approval dialog was closed: nothing was sent
        // MD / Director: the dialog already said "sent for approval"; the settings in force do not change yet
        if (res.sent === undefined) savedToast(t('trend.saved'), 'analytics.config');
        setDirty(false);
        onDone();
      }}
    >
      <ChangeNotice code="analytics.config" />
      <FormField<CfgIn>
        name="enabled"
        label={t('trend.cfg.enabled')}
        render={(f, _i, id) => (
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <Switch
              id={id}
              checked={f.value === true}
              onChange={f.onChange}
              disabled={!!lock && f.value !== true}
              checkedChildren={t('schedules.on')}
              unCheckedChildren={t('schedules.off')}
            />
            {lock && <PhaseTag flag={lock} />}
          </span>
        )}
      />
      {num('thresholdPct', t('trend.cfg.threshold'), t('trend.cfg.threshold_hint'))}
      {num('windowDays', t('trend.cfg.window'), t('trend.cfg.window_hint'))}
      {num('baselineDays', t('trend.cfg.baseline'), t('trend.cfg.baseline_hint'))}
      {num('minSamples', t('trend.cfg.min_samples'), t('trend.cfg.min_samples_hint'))}
      <FormField<CfgIn>
        name="roles"
        label={t('trend.cfg.roles')}
        extra={t('trend.cfg.roles_hint')}
        render={(f, invalid, id) => (
          <RoleSelect
            id={id}
            value={f.value as string[]}
            onChange={f.onChange}
            onBlur={f.onBlur}
            invalid={invalid}
          />
        )}
      />
    </Form>
  );
}

/** W-ANA trend alerts (ATOL-613): routes whose average rate moved beyond the threshold, and the alert settings. */
export default function TrendAlertsPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const days = DAYS.includes(Number(url.values['days'])) ? Number(url.values['days']) : 30;
  const alerts = useTrendAlerts(days);
  const cfg = useTrendConfig();
  const canConfig = usePermission(['analytics.config']);
  const canRates = usePermission(['rates.view']);
  const [editing, setEditing] = useState(false);

  const columns: AdminColumn<TrendAlert>[] = [
    {
      key: 'route',
      title: t('analysis.col.route'),
      card: 'title',
      render: (a) => a.route.label ?? a.route.id,
    },
    {
      key: 'dir',
      title: t('trend.col.move'),
      card: 'badge',
      render: (a) => {
        const up = a.direction === 'UP';
        const c = up ? statusColours.red : statusColours.green;
        return (
          <span
            data-testid={`alert-${a.direction}`}
            style={{ color: c.text, whiteSpace: 'nowrap' }}
          >
            {up ? (
              <ArrowUpOutlined style={{ color: c.solid }} />
            ) : (
              <ArrowDownOutlined style={{ color: c.solid }} />
            )}{' '}
            {t(up ? 'trend.up' : 'trend.down', { pct: Math.abs(a.changePct) })}
          </span>
        );
      },
    },
    {
      key: 'vt',
      title: t('analysis.col.vehicle_type'),
      render: (a) => a.vehicleType.name ?? '\u2014',
    },
    { key: 'day', title: t('trend.col.day'), priority: 2, render: (a) => formatDate(a.day) },
    ...(canRates
      ? [
          {
            key: 'avg',
            title: t('trend.col.averages'),
            priority: 2 as const,
            render: (a: TrendAlert) =>
              a.baselineAvgPaise !== undefined && a.recentAvgPaise !== undefined
                ? `${fullInr(a.baselineAvgPaise)} \u2192 ${fullInr(a.recentAvgPaise)}`
                : '\u2014',
          },
        ]
      : []),
    {
      key: 'sample',
      title: t('trend.col.sample'),
      priority: 3,
      align: 'right',
      render: (a) => `${a.sample.recent} / ${a.sample.baseline}`,
    },
    {
      key: 'open',
      title: '',
      card: 'actions',
      render: (a) => (
        <Link
          to={`/reports/heatmap?kind=rate&vehicleTypeId=${a.vehicleType.id}`}
          onClick={(e) => e.stopPropagation()}
        >
          {t('trend.open_heatmap')}
        </Link>
      ),
    },
  ];

  return (
    <PageContainer title={t('trend.title')} content={t('trend.intro')}>
      <Card
        size="small"
        style={{ marginBottom: 16 }}
        title={t('trend.cfg.title')}
        extra={
          canConfig && cfg.data ? (
            <Button icon={<SettingOutlined />} onClick={() => setEditing(true)}>
              {t('trend.cfg.edit')}
            </Button>
          ) : undefined
        }
      >
        <QueryState query={cfg} skeleton={{ variant: 'detail', rows: 2 }} isEmpty={() => false}>
          {(c) => (
            <Descriptions size="small" column={{ xs: 1, md: 2, xl: 3 }} data-testid="trend-config">
              <Descriptions.Item label={t('trend.cfg.enabled')}>
                <Tag>{t(c.enabled ? 'trend.cfg.on' : 'trend.cfg.off')}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('trend.cfg.threshold')}>
                {c.thresholdPct}%
              </Descriptions.Item>
              <Descriptions.Item label={t('trend.cfg.window')}>
                {t('trend.days', { n: c.windowDays })}
              </Descriptions.Item>
              <Descriptions.Item label={t('trend.cfg.baseline')}>
                {t('trend.days', { n: c.baselineDays })}
              </Descriptions.Item>
              <Descriptions.Item label={t('trend.cfg.min_samples')}>
                {c.minSamples}
              </Descriptions.Item>
              <Descriptions.Item label={t('trend.cfg.roles')}>
                {c.roles.length ? c.roles.join(', ') : '\u2014'}
              </Descriptions.Item>
            </Descriptions>
          )}
        </QueryState>
        {!canConfig && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t('trend.cfg.read_only')}
          </Typography.Text>
        )}
      </Card>
      <Segmented
        style={{ marginBottom: 16 }}
        value={days}
        aria-label={t('trend.filter.days')}
        onChange={(d) => url.set({ days: d === 30 ? undefined : d })}
        options={DAYS.map((d) => ({ value: d, label: t('trend.last_days', { n: d }) }))}
      />
      <AdminTable<TrendAlert>
        query={alerts}
        columns={columns}
        rowKey={(a) => a.id}
        pageSize={200}
        empty={{ title: t('trend.empty') }}
        ariaLabel={t('trend.title')}
      />
      <FormDrawer open={editing} title={t('trend.cfg.edit')} onClose={() => setEditing(false)}>
        {(setDirty) =>
          cfg.data && (
            <ConfigForm cfg={cfg.data} setDirty={setDirty} onDone={() => setEditing(false)} />
          )
        }
      </FormDrawer>
      <OrgChangeHost />
    </PageContainer>
  );
}
