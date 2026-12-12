import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Card, Descriptions, Input, Select, Space, Switch, Typography } from 'antd';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatInr } from '@atol/shared';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { useNeedsChangeApproval, useSendForApproval } from '@/features/approvals/changeRequest';
import { QueryState } from '@/components/QueryState';
import { PhaseTag, useAllFlags } from '@/features/flags/FlagLock';
import { MoneyInput } from '@/components/MoneyInput';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import {
  AI_FEATURES,
  AI_PROVIDERS,
  aiKeys,
  useAiSettings,
  useAiUsage,
  type AiSettings,
} from './api';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);
import {
  BUDGET_RUPEES,
  SERVER_FIELD,
  aiSettingsSchema,
  toFormValues,
  toPayload,
  type AiSettingsValues,
} from './aiSettingsForm';
import { UsageCard } from './AiUsageCards';

export { aiSettingsSchema, toFormValues, toPayload };
export type { AiSettingsValues };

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
                <MoneyInput
                  id={id}
                  value={f.value as number | null}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  status={inv ? 'error' : undefined}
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
