import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Card,
  Col,
  Descriptions,
  Input,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Typography,
} from 'antd';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { formatInr, formatIndianNumber } from '@atol/shared';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { useNeedsChangeApproval, useSendForApproval } from '@/features/approvals/changeRequest';
import { QueryState } from '@/components/QueryState';
import { PhaseTag, useAllFlags } from '@/features/flags/FlagLock';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { formatDate, formatMonthYear } from '@/lib/dates';
import { brand, neutral, statusColours } from '@/theme';
import {
  AI_FEATURES,
  AI_PROVIDERS,
  aiKeys,
  useAiSettings,
  useAiUsage,
  type AiSettings,
  type AiUsage,
} from './api';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'val.invalid_format');
const whole = (min: number, max: number) =>
  z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .int('val.integer')
    .min(min, vmsg('val.min', { min }))
    .max(max, vmsg('val.max', { max }));

export const BUDGET_RUPEES = { min: 1, max: 1_000_000_000 } as const;

/** Mirrors the API registry ranges (apps/api config/ai-email-settings.ts); the server stays the authority. */
export const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(AI_PROVIDERS),
  fallbackProvider: z.enum(AI_PROVIDERS).nullable(),
  budgetRupees: z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .min(BUDGET_RUPEES.min, vmsg('val.min', { min: BUDGET_RUPEES.min }))
    .max(BUDGET_RUPEES.max, vmsg('val.max', { max: formatIndianNumber(BUDGET_RUPEES.max) })),
  alertPercent: whole(10, 99),
  dailyQuotaPerFeature: whole(0, 1_000_000),
  features: z.record(z.boolean()),
  sources: z.object({ email: z.boolean(), whatsapp: z.boolean() }),
  briefingEnabled: z.boolean(),
  briefingTime: hhmm,
  reason: z.string().trim().max(300).optional(),
});
export type AiSettingsValues = z.input<typeof aiSettingsSchema>;

export const toFormValues = (s: AiSettings): AiSettingsValues => ({
  enabled: s.enabled,
  provider: s.provider,
  fallbackProvider: s.fallbackProvider,
  budgetRupees: s.monthlyBudgetPaise / 100,
  alertPercent: s.alertPercent,
  dailyQuotaPerFeature: s.dailyQuotaPerFeature,
  features: s.features,
  sources: s.sources,
  briefingEnabled: s.briefing.enabled,
  briefingTime: s.briefing.time,
  reason: '',
});

/** Only the keys that changed are sent, so the audit log shows real changes. */
export function toPayload(v: z.output<typeof aiSettingsSchema>, s: AiSettings) {
  const out: Record<string, unknown> = {};
  if (v.enabled !== s.enabled) out.enabled = v.enabled;
  if (v.provider !== s.provider) out.provider = v.provider;
  if (v.fallbackProvider !== s.fallbackProvider) out.fallbackProvider = v.fallbackProvider;
  const paise = Math.round(v.budgetRupees * 100);
  if (paise !== s.monthlyBudgetPaise) out.monthlyBudgetPaise = paise;
  if (v.alertPercent !== s.alertPercent) out.alertPercent = v.alertPercent;
  if (v.dailyQuotaPerFeature !== s.dailyQuotaPerFeature)
    out.dailyQuotaPerFeature = v.dailyQuotaPerFeature;
  if (JSON.stringify(v.features) !== JSON.stringify(s.features)) out.features = v.features;
  if (JSON.stringify(v.sources) !== JSON.stringify(s.sources)) out.sources = v.sources;
  if (v.briefingEnabled !== s.briefing.enabled || v.briefingTime !== s.briefing.time)
    out.briefing = { enabled: v.briefingEnabled, time: v.briefingTime };
  if (v.reason) out.reason = v.reason;
  return out;
}

const SERVER_FIELD: Record<string, keyof AiSettingsValues> = {
  'ai.monthlyBudgetPaise': 'budgetRupees',
  monthlyBudgetPaise: 'budgetRupees',
  'ai.alertPercent': 'alertPercent',
  alertPercent: 'alertPercent',
  'ai.dailyQuotaPerFeature': 'dailyQuotaPerFeature',
  dailyQuotaPerFeature: 'dailyQuotaPerFeature',
  'ai.briefing': 'briefingTime',
  briefing: 'briefingTime',
};

function BudgetMeter({ u, alert }: { u: AiUsage; alert: number }) {
  const { t } = useTranslation();
  const over = u.percent >= 100;
  const warn = u.percent >= alert;
  const colour = over ? statusColours.red.solid : warn ? statusColours.amber.solid : brand.blue;
  return (
    <div data-testid="budget-meter">
      <Progress
        percent={Math.min(100, Math.round(u.percent))}
        strokeColor={colour}
        format={() => `${u.percent}%`}
        aria-label={t('ai.usage.meter')}
      />
      <Typography.Text strong style={{ color: over ? statusColours.red.text : undefined }}>
        {over
          ? t('ai.usage.exhausted')
          : warn
            ? t('ai.usage.near_limit', { pct: alert })
            : t('ai.usage.within')}
      </Typography.Text>
    </div>
  );
}

function DailyChart({ u }: { u: AiUsage }) {
  const { t } = useTranslation();
  const days = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of u.daily) m.set(r.date, (m.get(r.date) ?? 0) + r.costPaise);
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [u.daily]);
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'none' },
        formatter: (raw: unknown) => {
          const i = (raw as { dataIndex: number }[])[0]?.dataIndex ?? 0;
          const d = days[i];
          return d ? `<b>${formatDate(d[0])}</b><br/>${formatInr(d[1])}` : '';
        },
      },
      xAxis: {
        type: 'category',
        data: days.map(([d]) => d.slice(8)),
        axisLabel: { color: neutral.grey600, fontSize: 12, hideOverlap: true },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: neutral.grey300 } },
      },
      yAxis: {
        type: 'value',
        minInterval: 100,
        axisLabel: { color: neutral.grey600, fontSize: 12, formatter: (v: number) => formatInr(v) },
        splitLine: { lineStyle: { color: neutral.grey100 } },
      },
      series: [
        {
          type: 'bar',
          name: t('ai.usage.daily_title'),
          barMaxWidth: 16,
          data: days.map(([, c]) => c),
          itemStyle: { color: brand.blue, borderRadius: [4, 4, 0, 0] },
        },
      ],
    }),
    [days, t],
  );
  if (!days.length)
    return <Typography.Text type="secondary">{t('ai.usage.no_spend')}</Typography.Text>;
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      style={{ height: 220, width: '100%' }}
    />
  );
}

function UsageCard({ u, alert }: { u: AiUsage; alert: number }) {
  const { t } = useTranslation();
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small" title={t('ai.usage.title', { month: formatMonthYear(u.month) })}>
        <Row gutter={[16, 16]}>
          <Col xs={12} md={8}>
            <Statistic
              title={t('ai.usage.spent')}
              value={formatInr(u.spentPaise)}
              data-testid="usage-spent"
            />
          </Col>
          <Col xs={12} md={8}>
            <Statistic title={t('ai.usage.cap')} value={formatInr(u.budgetPaise)} />
          </Col>
          <Col xs={24} md={8}>
            <Statistic
              title={t('ai.usage.left')}
              value={formatInr(Math.max(0, u.budgetPaise - u.spentPaise))}
            />
          </Col>
        </Row>
        <div style={{ marginTop: 12 }}>
          <BudgetMeter u={u} alert={alert} />
        </div>
      </Card>
      <Card size="small" title={t('ai.usage.daily_title')}>
        <DailyChart u={u} />
      </Card>
      <Card size="small" title={t('ai.usage.by_feature')}>
        <Table
          size="small"
          rowKey="feature"
          pagination={false}
          scroll={{ x: 'max-content' }}
          dataSource={u.byFeature}
          locale={{ emptyText: t('ai.usage.no_spend') }}
          columns={[
            {
              title: t('ai.usage.feature'),
              dataIndex: 'feature',
              render: (f: string) => t(`ai.feature.${f.replace('.', '_')}`, { defaultValue: f }),
            },
            {
              title: t('ai.usage.calls'),
              dataIndex: 'calls',
              align: 'right',
              render: (n: number) => formatIndianNumber(n),
            },
            {
              title: t('ai.usage.cost'),
              dataIndex: 'costPaise',
              align: 'right',
              render: (n: number) => formatInr(n),
            },
            {
              title: t('ai.outcome.accepted'),
              key: 'a',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['ACCEPTED'] ?? 0),
            },
            {
              title: t('ai.outcome.edited'),
              key: 'e',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['EDITED'] ?? 0),
            },
            {
              title: t('ai.outcome.rejected'),
              key: 'r',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['REJECTED'] ?? 0),
            },
          ]}
        />
      </Card>
    </Space>
  );
}

export function SettingsForm({ s }: { s: AiSettings }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const form = useZodForm(aiSettingsSchema, toFormValues(s));
  const features = form.watch('features');
  const budget = form.watch('budgetRupees');
  const enabled = form.watch('enabled');
  const sources = form.watch('sources');
  // MD / Director: the change is sent for approval, not saved (G1, doc 03 "A" cell of config.ai)
  const viaApproval = useNeedsChangeApproval('config.ai');
  const [sent, setSent] = useState(false);
  const proposal = useSendForApproval(() => setSent(true));

  return (
    <>
      {viaApproval && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={sent ? t('approvals.change.sent_notice') : t('ai.settings.approval_notice')}
          data-testid="change-notice"
        />
      )}
      <Form
        form={form}
        name="ai-settings"
        guardUnsaved={false}
        submitLabel={viaApproval ? t('approvals.change.send') : t('common.button.save')}
        submittingLabel={t('settings.saving')}
        onSubmit={async (v) => {
          const payload = toPayload(v, s);
          if (Object.keys(payload).filter((k) => k !== 'reason').length === 0) {
            notify.info(t('ai.settings.no_change'));
            return;
          }
          if (viaApproval) {
            const values = Object.fromEntries(
              Object.entries(payload).filter(([k]) => k !== 'reason'),
            );
            proposal.ask('AI_SETTINGS', { values });
            return;
          }
          try {
            await api.put('/ai/settings', payload);
          } catch (e) {
            const err = toAppError(e);
            if (err.status === 422 && err.fieldErrors.length) {
              err.fieldErrors.forEach((fe) => {
                const name = SERVER_FIELD[fe.field];
                if (name)
                  form.setError(name, {
                    type: 'server',
                    message: vmsg(`val.${fe.code.toLowerCase()}`, fe.params),
                  });
              });
              if (err.fieldErrors.some((fe) => SERVER_FIELD[fe.field])) return;
            }
            throw e;
          }
          await Promise.all([
            qc.invalidateQueries({ queryKey: aiKeys.settings }),
            qc.invalidateQueries({ queryKey: aiKeys.usage }),
          ]);
          notify.success(t('settings.toast.saved'));
        }}
      >
        <Card size="small" title={t('ai.settings.general')} style={{ marginBottom: 16 }}>
          <FormField<AiSettingsValues>
            name="enabled"
            label=""
            render={(f) => (
              <Space>
                <Switch
                  checked={!!f.value}
                  onChange={f.onChange}
                  aria-label={t('ai.settings.enabled')}
                />
                {t('ai.settings.enabled')}
              </Space>
            )}
          />
          {enabled && !s.enabled && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={t('ai.settings.enable_note')}
            />
          )}
          <div className="ai-grid">
            <FormField<AiSettingsValues>
              name="provider"
              label={t('ai.settings.provider')}
              render={(f, _i, id) => (
                <Select
                  id={id}
                  value={f.value as string}
                  onChange={f.onChange}
                  options={AI_PROVIDERS.map((p) => ({
                    value: p,
                    label: `${t(`ai.provider.${p}`)}${s.providersConfigured[p] ? '' : ` (${t('ai.settings.no_key')})`}`,
                  }))}
                />
              )}
            />
            <FormField<AiSettingsValues>
              name="fallbackProvider"
              label={t('ai.settings.fallback')}
              render={(f, _i, id) => (
                <Select
                  id={id}
                  allowClear
                  value={(f.value as string | null) ?? undefined}
                  onChange={(v) => f.onChange(v ?? null)}
                  placeholder={t('ai.settings.fallback_none')}
                  options={AI_PROVIDERS.map((p) => ({ value: p, label: t(`ai.provider.${p}`) }))}
                />
              )}
            />
          </div>
        </Card>

        <Card size="small" title={t('ai.settings.budget')} style={{ marginBottom: 16 }}>
          <div className="ai-grid">
            <FormField<AiSettingsValues>
              name="budgetRupees"
              label={t('ai.settings.monthly_cap')}
              extra={
                typeof budget === 'number'
                  ? t('ai.settings.cap_preview', { amount: formatInr(Math.round(budget * 100)) })
                  : t('settings.range_money', {
                      min: formatInr(BUDGET_RUPEES.min * 100),
                      max: formatInr(BUDGET_RUPEES.max * 100),
                    })
              }
              render={(f, inv, id) => (
                <UnitInputNumber
                  id={id}
                  value={f.value as number | null}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  status={inv ? 'error' : undefined}
                  addonBefore={'₹'}
                  inputMode="numeric"
                />
              )}
            />
            <FormField<AiSettingsValues>
              name="alertPercent"
              label={t('ai.settings.alert_percent')}
              extra={t('settings.range', { min: 10, max: 99 })}
              render={(f, inv, id) => (
                <UnitInputNumber
                  id={id}
                  value={f.value as number | null}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  status={inv ? 'error' : undefined}
                  unit="%"
                  precision={0}
                  inputMode="numeric"
                />
              )}
            />
            <FormField<AiSettingsValues>
              name="dailyQuotaPerFeature"
              label={t('ai.settings.daily_quota')}
              extra={t('ai.settings.daily_quota_hint')}
              render={(f, inv, id) => (
                <UnitInputNumber
                  id={id}
                  value={f.value as number | null}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  status={inv ? 'error' : undefined}
                  precision={0}
                  inputMode="numeric"
                />
              )}
            />
          </div>
        </Card>

        <Card size="small" title={t('ai.settings.features')} style={{ marginBottom: 16 }}>
          <Descriptions column={{ xs: 1, md: 2 }} size="small" bordered={false}>
            {AI_FEATURES.map((k) => (
              <Descriptions.Item key={k} label={t(`ai.feature.${k.replace('.', '_')}`)}>
                <Switch
                  checked={features?.[k] ?? false}
                  onChange={(v) =>
                    form.setValue('features', { ...features, [k]: v }, { shouldDirty: true })
                  }
                  aria-label={t(`ai.feature.${k.replace('.', '_')}`)}
                />
              </Descriptions.Item>
            ))}
          </Descriptions>
        </Card>

        <AiExtrasCard />

        <Card size="small" title={t('ai.settings.sources')} style={{ marginBottom: 16 }}>
          <Typography.Paragraph type="secondary">
            {t('ai.settings.sources_note')}
          </Typography.Paragraph>
          {(['email', 'whatsapp'] as const).map((k) => (
            <div key={k} style={{ marginBottom: 8 }}>
              <Space>
                <Switch
                  checked={sources[k]}
                  onChange={(v) =>
                    form.setValue('sources', { ...sources, [k]: v }, { shouldDirty: true })
                  }
                  aria-label={t(`ai.settings.source_${k}`)}
                />
                {t(`ai.settings.source_${k}`)}
              </Space>
            </div>
          ))}
        </Card>

        <Card size="small" title={t('ai.settings.briefing')} style={{ marginBottom: 16 }}>
          <FormField<AiSettingsValues>
            name="briefingEnabled"
            label=""
            render={(f) => (
              <Space>
                <Switch
                  checked={!!f.value}
                  onChange={f.onChange}
                  aria-label={t('ai.settings.briefing_on')}
                />
                {t('ai.settings.briefing_on')}
              </Space>
            )}
          />
          <FormField<AiSettingsValues>
            name="briefingTime"
            label={t('ai.settings.briefing_time')}
            render={(f, inv, id) => (
              <Input
                id={id}
                {...f}
                value={f.value as string}
                status={inv ? 'error' : undefined}
                placeholder="07:30"
                style={{ maxWidth: 140 }}
              />
            )}
          />
        </Card>

        <FormField<AiSettingsValues>
          name="reason"
          label={t('ai.settings.reason')}
          render={(f, _i, id) => (
            <Input
              id={id}
              maxLength={300}
              value={(f.value as string) ?? ''}
              onChange={f.onChange}
            />
          )}
        />
      </Form>
      {proposal.dialog}
    </>
  );
}

/** W-AI-01 / ATOL-513, 525: AI usage against the monthly cap, and the switches, provider and limits (admin only). */
/** The Phase 2 AI switches (`ai.extras`), read-only here: a locked one shows its phase label (D-96). */
function AiExtrasCard() {
  const { t } = useTranslation();
  const flags = (useAllFlags() ?? []).filter((f) => f.settingKey === 'ai.extras');
  if (!flags.length) return null;
  return (
    <Card size="small" title={t('ai.settings.extras')} style={{ marginBottom: 16 }}>
      <Typography.Paragraph type="secondary">{t('ai.settings.extras_note')}</Typography.Paragraph>
      <Descriptions column={{ xs: 1, md: 2 }} size="small">
        {flags.map((f) => (
          <Descriptions.Item
            key={f.id}
            label={t(`flags.items.${f.id}.name`, { defaultValue: f.id })}
          >
            <Space>
              <Switch
                checked={f.enabled}
                disabled
                aria-label={t(`flags.items.${f.id}.name`, { defaultValue: f.id })}
              />
              <PhaseTag flag={f} />
            </Space>
          </Descriptions.Item>
        ))}
      </Descriptions>
    </Card>
  );
}

export default function AiAdminPage() {
  const { t } = useTranslation();
  const usage = useAiUsage();
  const settings = useAiSettings();
  return (
    <PageContainer title={t('ai.admin.title')} subTitle={t('ai.admin.subtitle')}>
      <QueryState query={settings} skeleton={{ variant: 'detail' }}>
        {(s) => (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {!s.envEnabled && (
              <Alert
                type="error"
                showIcon
                message={t('ai.admin.env_off_title')}
                description={t('ai.admin.env_off_body')}
              />
            )}
            {s.envEnabled && !s.enabled && (
              <Alert
                type="warning"
                showIcon
                message={t('ai.admin.off_title')}
                description={t('ai.admin.off_body')}
              />
            )}
            {s.enabled && !s.availableNow && (
              <Alert
                type="warning"
                showIcon
                message={t('ai.admin.unavailable_title')}
                description={t('ai.admin.unavailable_body')}
              />
            )}
            {s.availableNow && <Alert type="success" showIcon message={t('ai.admin.ok')} />}
            <QueryState query={usage} skeleton={{ variant: 'detail' }}>
              {(u) => <UsageCard u={u} alert={s.alertPercent} />}
            </QueryState>
            <SettingsForm key={JSON.stringify(s)} s={s} />
          </Space>
        )}
      </QueryState>
    </PageContainer>
  );
}
