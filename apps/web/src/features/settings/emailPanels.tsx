import { Alert, Input, Space, Switch } from 'antd';
import { PhaseTag, useFlagLock } from '@/features/flags/FlagLock';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { usePermission } from '@/hooks/usePermission';
import { FlagRow, SettingShell, useSaver, vkey, type PanelCtx } from './panels';

type Field =
  | { name: string; kind: 'int'; min: number; max: number; unit?: 'min' | 'pct' | 'mb' | 'days' }
  | { name: string; kind: 'bool' }
  | { name: string; kind: 'time' };

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'val.invalid_format');

/** Same ranges as the API registry (apps/api config/ai-email-settings.ts); the server stays the authority. */
export const CATEGORY_KEYS = [
  'ENQUIRY',
  'RATE_REQUEST',
  'VENDOR_RATE',
  'CLIENT_FOLLOWUP',
  'COMPLAINT',
  'PAYMENT',
  'OTHER',
] as const;

const SLA_FIELDS: Field[] = CATEGORY_KEYS.map((c) => ({
  name: c,
  kind: 'int',
  min: 5,
  max: 2880,
  unit: 'min',
}));

const ESCALATION_FIELDS: Field[] = [
  { name: 'reminderPct', kind: 'int', min: 10, max: 99, unit: 'pct' },
  { name: 'gmAfterMin', kind: 'int', min: 30, max: 10080, unit: 'min' },
  { name: 'minStepMin', kind: 'int', min: 1, max: 240, unit: 'min' },
  { name: 'respectWorkingHours', kind: 'bool' },
];

const SUMMARY_FIELDS: Field[] = [
  { name: 'time', kind: 'time' },
  { name: 'scorecardTime', kind: 'time' },
  { name: 'sendWhenEmpty', kind: 'bool' },
];

const ATTACH_FIELDS: Field[] = [
  { name: 'maxStoreMb', kind: 'int', min: 1, max: 100, unit: 'mb' },
  { name: 'maxSendMb', kind: 'int', min: 1, max: 25, unit: 'mb' },
];

export function emailObjectSchema(fields: Field[]) {
  return z.object(
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        f.kind === 'bool'
          ? z.boolean()
          : f.kind === 'time'
            ? hhmm
            : z
                .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
                .int('val.integer')
                .min(f.min, vmsg('val.min', { min: f.min }))
                .max(f.max, vmsg('val.max', { max: f.max })),
      ]),
    ),
  );
}

/** A switch inside an object setting: disabled with the phase label when it is a switch of an unlicensed phase (D-96). */
function ObjectSwitch({
  settingKey,
  field,
  checked,
  onChange,
  disabled,
  label,
}: {
  settingKey: string;
  field: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
  label: string;
}) {
  const lock = useFlagLock(settingKey, field);
  return (
    <Space>
      <Switch
        checked={checked}
        onChange={onChange}
        disabled={disabled || (!!lock && !checked)}
        aria-label={label}
      />
      {label}
      {lock && <PhaseTag flag={lock} />}
    </Space>
  );
}

const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '0 16px',
};

/** One settings key that holds an object of whole numbers, times and switches. */
function ObjectCard({
  ctx,
  settingKey,
  fields,
  title,
  description,
  label,
}: {
  ctx: PanelCtx;
  settingKey: string;
  fields: Field[];
  title: string;
  description?: string;
  label: (name: string) => string;
}) {
  const { t } = useTranslation();
  const schema = useMemo(() => emailObjectSchema(fields), [fields]);
  const form = useZodForm(schema, (ctx.entries.get(settingKey)?.value ?? {}) as never);
  const run = useSaver(ctx, settingKey, fields[0]?.name ?? '');
  return (
    <SettingShell ctx={ctx} settingKey={settingKey} title={title} description={description}>
      {(locked) => (
        <Form
          form={form}
          name={settingKey}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v, form as never)}
        >
          <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
            <div style={grid}>
              {fields.map((f) => (
                <FormField
                  key={f.name}
                  name={f.name as never}
                  label={f.kind === 'bool' ? '' : label(f.name)}
                  extra={
                    f.kind === 'int'
                      ? t('settings.range', { min: f.min, max: f.max })
                      : f.kind === 'time'
                        ? t('settings.email.time_hint')
                        : undefined
                  }
                  render={(c, inv, id) =>
                    f.kind === 'bool' ? (
                      <ObjectSwitch
                        settingKey={settingKey}
                        field={f.name}
                        checked={!!c.value}
                        onChange={c.onChange}
                        disabled={locked}
                        label={label(f.name)}
                      />
                    ) : f.kind === 'time' ? (
                      <Input
                        id={id}
                        value={(c.value as string) ?? ''}
                        onChange={c.onChange}
                        onBlur={c.onBlur}
                        status={inv ? 'error' : undefined}
                        placeholder="08:30"
                        disabled={locked}
                      />
                    ) : (
                      <UnitInputNumber
                        id={id}
                        value={c.value as number | null}
                        onChange={c.onChange}
                        onBlur={c.onBlur}
                        status={inv ? 'error' : undefined}
                        unit={f.unit ? t(`settings.email.unit_${f.unit}`) : undefined}
                        inputMode="numeric"
                        precision={0}
                        disabled={locked}
                      />
                    )
                  }
                />
              ))}
            </div>
          </fieldset>
        </Form>
      )}
    </SettingShell>
  );
}

function SyncDaysCard({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const fields: Field[] = [{ name: 'days', kind: 'int', min: 1, max: 365, unit: 'days' }];
  const key = 'email.initialSyncDays';
  const schema = useMemo(() => emailObjectSchema(fields), []); // eslint-disable-line react-hooks/exhaustive-deps
  const form = useZodForm(schema, { days: ctx.entries.get(key)?.value ?? 90 } as never);
  const run = useSaver(ctx, key, 'days');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t('settings.email.sync_days')}
      description={t('settings.email.sync_days_hint')}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run((v as { days: number }).days, form as never)}
        >
          <FormField
            name={'days' as never}
            label={t('settings.email.sync_days')}
            extra={t('settings.range', { min: 1, max: 365 })}
            render={(c, inv, id) => (
              <UnitInputNumber
                id={id}
                value={c.value as number | null}
                onChange={c.onChange}
                onBlur={c.onBlur}
                status={inv ? 'error' : undefined}
                unit={t('settings.email.unit_days')}
                precision={0}
                inputMode="numeric"
                disabled={locked}
              />
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

/** Channel settings for email (ATOL-525, M16 / M18): the channel switch, reply timers, escalation, summary and limits. */
export function EmailPanel({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const canAi = usePermission('config.ai');
  const canConnect = usePermission('email.connect');
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message={t('settings.email.links')}
        description={
          <Space wrap>
            {canConnect && <Link to="/email/accounts">{t('email.nav.accounts')}</Link>}
            {canAi && <Link to="/admin/ai">{t('ai.nav.admin')}</Link>}
          </Space>
        }
      />
      <FlagRow
        key={vkey(ctx, 'channel.email.enabled')}
        ctx={ctx}
        settingKey="channel.email.enabled"
      />
      <ObjectCard
        key={vkey(ctx, 'email.sla.minutes')}
        ctx={ctx}
        settingKey="email.sla.minutes"
        fields={SLA_FIELDS}
        title={t('settings.email.sla')}
        description={t('settings.email.sla_hint')}
        label={(n) => t(`email.category.${n.toLowerCase()}`)}
      />
      <ObjectCard
        key={vkey(ctx, 'email.escalation')}
        ctx={ctx}
        settingKey="email.escalation"
        fields={ESCALATION_FIELDS}
        title={t('settings.email.escalation')}
        description={t('settings.email.escalation_hint')}
        label={(n) => t(`settings.email.f.${n}`)}
      />
      <ObjectCard
        key={vkey(ctx, 'email.dailySummary')}
        ctx={ctx}
        settingKey="email.dailySummary"
        fields={SUMMARY_FIELDS}
        title={t('settings.email.summary')}
        label={(n) => t(`settings.email.f.${n}`)}
      />
      <ObjectCard
        key={vkey(ctx, 'email.attachments')}
        ctx={ctx}
        settingKey="email.attachments"
        fields={ATTACH_FIELDS}
        title={t('settings.email.attachments')}
        description={t('settings.email.attachments_hint')}
        label={(n) => t(`settings.email.f.${n}`)}
      />
      <SyncDaysCard key={vkey(ctx, 'email.initialSyncDays')} ctx={ctx} />
    </Space>
  );
}
