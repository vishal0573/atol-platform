import { MoneyInput } from '@/components/MoneyInput';
import { useMutation } from '@tanstack/react-query';
import { Checkbox, Collapse, Select, Space, Switch, Typography } from 'antd';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type z } from 'zod';
import { formatInr, formatIndianNumber } from '@atol/shared';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { PhaseTag, useFlagLock } from '@/features/flags/FlagLock';
import { CHANGE_SENT } from './api';
import {
  INT_SETTINGS,
  LATE_QUOTE_POLICIES,
  MATCHING_FLAGS,
  MAX_RATE_PAISE,
  MAX_RECIPIENTS,
  PRIORITIES,
  TIMER_KINDS,
  intSettingSchema,
  latePolicySchema,
  maxRateSchema,
  maxRecipientsSchema,
  timerKey,
  timerSchema,
  type IntSettingKey,
  type TimerKind,
} from './registry';
import { NumberInput, SettingShell, grid, useSaver, vkey, type PanelCtx } from './panelKit';

export { SettingShell, useSaver, vkey, type PanelCtx };
export { AppVersionsPanel, WorkingHoursPanel } from './platformPanels';

// ------------------------------------------------------------------ timers

type TimerValues = z.input<ReturnType<typeof timerSchema>>;

function TimerForm({ ctx, kind, priority }: { ctx: PanelCtx; kind: TimerKind; priority: string }) {
  const { t } = useTranslation();
  const key = timerKey(kind.kind, priority as (typeof PRIORITIES)[number]);
  const entry = ctx.entries.get(key);
  const schema = useMemo(() => timerSchema(kind), [kind]);
  const form = useZodForm(schema, (entry?.value ?? {}) as TimerValues);
  const run = useSaver(ctx, key, 'ackMin');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t(`settings.priority.${priority.toLowerCase()}`)}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v, form as never)}
        >
          <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
            <div style={grid}>
              <FormField<TimerValues>
                name="ackMin"
                label={t('settings.timers.ack')}
                extra={t('settings.range', { min: kind.ack[0], max: kind.ack[1] })}
                render={(f, inv, id) => (
                  <NumberInput
                    f={f}
                    invalid={inv}
                    id={id}
                    unit={t('settings.unit.min')}
                    disabled={locked}
                  />
                )}
              />
              <FormField<TimerValues>
                name="firstQuoteMin"
                label={t('settings.timers.first_quote')}
                extra={t('settings.range', { min: kind.firstQuote[0], max: kind.firstQuote[1] })}
                render={(f, inv, id) => (
                  <NumberInput
                    f={f}
                    invalid={inv}
                    id={id}
                    unit={t('settings.unit.min')}
                    disabled={locked}
                  />
                )}
              />
              <FormField<TimerValues>
                name="quoteDeadlineMin"
                label={t('settings.timers.deadline')}
                extra={t('settings.range', { min: kind.deadline[0], max: kind.deadline[1] })}
                render={(f, inv, id) => (
                  <NumberInput
                    f={f}
                    invalid={inv}
                    id={id}
                    unit={t('settings.unit.min')}
                    disabled={locked}
                  />
                )}
              />
            </div>
            <FormField<TimerValues>
              name="respectWorkingHours"
              label=""
              render={(f) => (
                <Space>
                  <Switch
                    checked={!!f.value}
                    onChange={f.onChange}
                    disabled={locked}
                    aria-label={t('settings.timers.respect_hours')}
                  />
                  {t('settings.timers.respect_hours')}
                </Space>
              )}
            />
          </fieldset>
        </Form>
      )}
    </SettingShell>
  );
}

export function TimersPanel({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  return (
    <Collapse
      defaultActiveKey={[TIMER_KINDS[0]!.kind]}
      items={TIMER_KINDS.map((k) => ({
        key: k.kind,
        label: t(`settings.timers.kind.${k.kind}`),
        children: (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Text type="secondary">{t('settings.timers.order_hint')}</Typography.Text>
            {PRIORITIES.map((p) => (
              <TimerForm key={vkey(ctx, timerKey(k.kind, p))} ctx={ctx} kind={k} priority={p} />
            ))}
          </Space>
        ),
      }))}
    />
  );
}

// ------------------------------------------------------------------ matching

type RecipientValues = z.input<typeof maxRecipientsSchema>;

function MaxRecipientsCard({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const key = 'matching.maxVendorRecipients';
  const entry = ctx.entries.get(key);
  const current = entry?.value as number | null | undefined;
  const form = useZodForm(maxRecipientsSchema, {
    unlimited: current === null,
    value: current ?? null,
  } as RecipientValues);
  const run = useSaver(ctx, key, 'value');
  const unlimited = form.watch('unlimited');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t('settings.matching.max_recipients')}
      description={t('settings.matching.max_recipients_hint')}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v.unlimited ? null : v.value, form as never)}
        >
          <FormField<RecipientValues>
            name="value"
            label={t('settings.matching.max_recipients_label')}
            extra={t('settings.range', {
              min: MAX_RECIPIENTS.min,
              max: formatIndianNumber(MAX_RECIPIENTS.max),
            })}
            render={(f, inv, id) => (
              <NumberInput f={f} invalid={inv} id={id} disabled={locked || unlimited} />
            )}
          />
          <FormField<RecipientValues>
            name="unlimited"
            label=""
            render={(f) => (
              <Checkbox
                checked={!!f.value}
                disabled={locked}
                onChange={(e) => f.onChange(e.target.checked)}
              >
                {t('settings.matching.no_cap')}
              </Checkbox>
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

export function FlagRow({ ctx, settingKey }: { ctx: PanelCtx; settingKey: string }) {
  const { t } = useTranslation();
  const entry = ctx.entries.get(settingKey);
  const m = useMutation({ mutationFn: (v: boolean) => ctx.save(settingKey, v) });
  const lock = useFlagLock(settingKey);
  return (
    <SettingShell
      ctx={ctx}
      settingKey={settingKey}
      title={t(`settings.flag.${settingKey}`)}
      description={t(`settings.flag.${settingKey}_hint`)}
    >
      {(locked) => (
        <Space>
          <Switch
            checked={entry?.value === true}
            loading={m.isPending}
            disabled={locked || (!!lock && entry?.value !== true)}
            aria-label={t(`settings.flag.${settingKey}`)}
            onChange={(v) =>
              m.mutate(v, {
                onSuccess: (res) =>
                  notify.success(
                    res === CHANGE_SENT ? t('approvals.msg.requested') : t('settings.toast.saved'),
                  ),
              })
            }
          />
          {t(entry?.value === true ? 'settings.on' : 'settings.off')}
          {lock && <PhaseTag flag={lock} />}
        </Space>
      )}
    </SettingShell>
  );
}

/** One whole-number setting; title, hint and label come from `settings.int.<key>.*` (D-115). */
function IntSettingCard({ ctx, settingKey }: { ctx: PanelCtx; settingKey: IntSettingKey }) {
  const { t } = useTranslation();
  const def = INT_SETTINGS[settingKey];
  const schema = useMemo(() => intSettingSchema(settingKey), [settingKey]);
  const current = ctx.entries.get(settingKey)?.value;
  const form = useZodForm(schema, { value: typeof current === 'number' ? current : def.min });
  const run = useSaver(ctx, settingKey, 'value');
  const tk = `settings.int.${settingKey}`;
  return (
    <SettingShell
      ctx={ctx}
      settingKey={settingKey}
      title={t(`${tk}.title`)}
      description={t(`${tk}.hint`)}
    >
      {(locked) => (
        <Form
          form={form}
          name={settingKey}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v.value, form as never)}
        >
          <FormField<z.input<typeof schema>>
            name="value"
            label={t(`${tk}.label`)}
            extra={t('settings.range', { min: def.min, max: def.max })}
            render={(f, inv, id) => (
              <NumberInput
                f={f}
                invalid={inv}
                id={id}
                disabled={locked}
                unit={def.unit === '%' ? '%' : t('settings.unit.days')}
              />
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

export function MatchingPanel({ ctx }: { ctx: PanelCtx }) {
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <MaxRecipientsCard key={vkey(ctx, 'matching.maxVendorRecipients')} ctx={ctx} />
      {MATCHING_FLAGS.map((k) => (
        <FlagRow key={k} ctx={ctx} settingKey={k} />
      ))}
      <IntSettingCard
        key={vkey(ctx, 'matching.returnLoadWindowDays')}
        ctx={ctx}
        settingKey="matching.returnLoadWindowDays"
      />
    </Space>
  );
}

// ------------------------------------------------------------------ quotes

function LatePolicyCard({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const key = 'quote.lateQuotePolicy';
  const form = useZodForm(latePolicySchema, {
    policy:
      (ctx.entries.get(key)?.value as (typeof LATE_QUOTE_POLICIES)[number]) ?? 'ACCEPT_FLAGGED',
  });
  const run = useSaver(ctx, key, 'policy');
  return (
    <SettingShell ctx={ctx} settingKey={key} title={t('settings.quote.late_policy')}>
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v.policy, form as never)}
        >
          <FormField<z.input<typeof latePolicySchema>>
            name="policy"
            label={t('settings.quote.late_policy_label')}
            render={(f, inv, id) => (
              <Select
                id={id}
                value={f.value as string}
                onChange={f.onChange}
                disabled={locked}
                status={inv ? 'error' : undefined}
                options={LATE_QUOTE_POLICIES.map((p) => ({
                  value: p,
                  label: t(`settings.quote.policy.${p.toLowerCase()}`),
                }))}
              />
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

function MaxRateCard({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const key = 'quote.maxRatePaise';
  const paise = Number(ctx.entries.get(key)?.value ?? 0);
  const form = useZodForm(maxRateSchema, { rupees: paise / 100 });
  const run = useSaver(ctx, key, 'rupees');
  const rupees = form.watch('rupees');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t('settings.quote.max_rate')}
      description={t('settings.quote.max_rate_hint')}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(Math.round(v.rupees * 100), form as never)}
        >
          <FormField<z.input<typeof maxRateSchema>>
            name="rupees"
            label={t('settings.quote.max_rate_label')}
            extra={
              typeof rupees === 'number'
                ? t('settings.quote.max_rate_preview', {
                    amount: formatInr(Math.round(rupees * 100)),
                  })
                : t('settings.range_money', {
                    min: formatInr(MAX_RATE_PAISE.min),
                    max: formatInr(MAX_RATE_PAISE.max),
                  })
            }
            render={(f, inv, id) => (
              <MoneyInput
                id={id}
                value={f.value as number | null}
                onChange={f.onChange}
                onBlur={f.onBlur}
                disabled={locked}
                status={inv ? 'error' : undefined}
                style={{ width: '100%' }}
              />
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

export function QuotesPanel({ ctx }: { ctx: PanelCtx }) {
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <LatePolicyCard key={vkey(ctx, 'quote.lateQuotePolicy')} ctx={ctx} />
      <MaxRateCard key={vkey(ctx, 'quote.maxRatePaise')} ctx={ctx} />
      <FlagRow ctx={ctx} settingKey="quote.lastPlacedCheck" />
      <IntSettingCard
        key={vkey(ctx, 'quote.aboveLastPlacedPct')}
        ctx={ctx}
        settingKey="quote.aboveLastPlacedPct"
      />
      <IntSettingCard
        key={vkey(ctx, 'quote.costlierSelectionVariancePct')}
        ctx={ctx}
        settingKey="quote.costlierSelectionVariancePct"
      />
    </Space>
  );
}
