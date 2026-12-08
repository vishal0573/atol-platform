import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useMutation } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Checkbox,
  Collapse,
  Input,
  Select,
  Space,
  Switch,
  Tag,
  TimePicker,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type z } from 'zod';
import { formatInr, formatIndianNumber } from '@atol/shared';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { formatTime } from '@/lib/dates';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { PhaseTag, useFlagLock } from '@/features/flags/FlagLock';
import { CHANGE_SENT, type SettingEntry } from './api';
import {
  APP_FLAVORS,
  LATE_QUOTE_POLICIES,
  MATCHING_FLAGS,
  MAX_RATE_PAISE,
  MAX_RECIPIENTS,
  PRIORITIES,
  TIMER_KINDS,
  latePolicySchema,
  localFieldName,
  maxRateSchema,
  maxRecipientsSchema,
  semverSchema,
  timerKey,
  timerSchema,
  workingHoursSchema,
  type SettingScope,
  type TimerKind,
} from './registry';

/** Remount a card when its stored value or the viewed scope changes, so the form shows what was saved. */
export const vkey = (ctx: PanelCtx, key: string) =>
  `${key}:${ctx.scope}:${JSON.stringify(ctx.entries.get(key)?.value)}`;

export interface PanelCtx {
  scope: SettingScope;
  entries: Map<string, SettingEntry>;
  save: (key: string, value: unknown) => Promise<unknown>;
  reset: (key: string) => Promise<unknown>;
}

/** Re-throws API field errors under the form's own field names (server field = `<key>.<path>`). */
export function useSaver(ctx: PanelCtx, key: string, fallbackField: string) {
  const { t } = useTranslation();
  return async (
    value: unknown,
    form: { setError: (n: never, e: { type: string; message: string }) => void },
  ) => {
    try {
      const res = await ctx.save(key, value);
      notify.success(
        res === CHANGE_SENT ? t('approvals.msg.requested') : t('settings.toast.saved'),
      );
    } catch (e) {
      const err = toAppError(e);
      if (err.status === 422 && err.fieldErrors.length) {
        err.fieldErrors.forEach((fe) => {
          const name = localFieldName(key, fe.field, fallbackField);
          const msgKey = `val.${fe.code.toLowerCase()}`;
          form.setError(name as never, { type: 'server', message: vmsg(msgKey, fe.params) });
        });
        return;
      }
      throw e;
    }
  };
}

// ------------------------------------------------------------------ card shell

export function SettingShell({
  ctx,
  settingKey,
  title,
  description,
  children,
}: {
  ctx: PanelCtx;
  settingKey: string;
  title: ReactNode;
  description?: ReactNode;
  children: (disabled: boolean) => ReactNode;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const entry = ctx.entries.get(settingKey);
  const branchCapable = entry?.scopes.includes('BRANCH') ?? false;
  const locked = ctx.scope === 'BRANCH' && !branchCapable;
  const reset = useMutation({
    mutationFn: () => ctx.reset(settingKey),
    onSuccess: (res) =>
      notify.success(
        res === CHANGE_SENT ? t('approvals.msg.requested') : t('settings.toast.reset'),
      ),
  });
  if (!entry) return null;

  const source =
    entry.source === 'BRANCH'
      ? 'settings.source.branch'
      : entry.source === 'GLOBAL'
        ? ctx.scope === 'BRANCH'
          ? 'settings.source.inherited'
          : 'settings.source.custom'
        : 'settings.source.default';

  return (
    <Card
      size="small"
      title={title}
      extra={
        <Space wrap>
          <Tag>{t(source)}</Tag>
          {entry.overridden && !locked && (
            <Button
              size="small"
              loading={reset.isPending}
              onClick={() =>
                modal.confirm({
                  title: t('settings.reset.title'),
                  content: t(
                    ctx.scope === 'BRANCH'
                      ? 'settings.reset.body_branch'
                      : 'settings.reset.body_global',
                  ),
                  okText: t('settings.reset.button'),
                  cancelText: t('common.button.cancel'),
                  onOk: () => reset.mutateAsync().catch(() => undefined),
                })
              }
            >
              {t('settings.reset.button')}
            </Button>
          )}
        </Space>
      }
    >
      {description && (
        <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
          {description}
        </Typography.Paragraph>
      )}
      {locked && (
        <Typography.Paragraph type="warning">
          {t('settings.company_wide_only')}
        </Typography.Paragraph>
      )}
      {children(locked)}
    </Card>
  );
}

const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '0 16px',
};

const NumberInput = ({
  f,
  invalid,
  id,
  unit,
  disabled,
}: {
  f: { value: unknown; onChange: (v: unknown) => void; onBlur: () => void };
  invalid: boolean;
  id: string;
  unit?: string;
  disabled?: boolean;
}) => (
  <UnitInputNumber
    id={id}
    value={f.value as number | null}
    onChange={f.onChange}
    onBlur={f.onBlur}
    status={invalid ? 'error' : undefined}
    unit={unit}
    inputMode="numeric"
    precision={0}
    disabled={disabled}
    style={{ width: '100%' }}
  />
);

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

export function MatchingPanel({ ctx }: { ctx: PanelCtx }) {
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <MaxRecipientsCard key={vkey(ctx, 'matching.maxVendorRecipients')} ctx={ctx} />
      {MATCHING_FLAGS.map((k) => (
        <FlagRow key={k} ctx={ctx} settingKey={k} />
      ))}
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
              <UnitInputNumber
                id={id}
                value={f.value as number | null}
                onChange={f.onChange}
                onBlur={f.onBlur}
                disabled={locked}
                status={inv ? 'error' : undefined}
                addonBefore={'₹'}
                inputMode="numeric"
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
    </Space>
  );
}

// ------------------------------------------------------------------ working hours

type HoursValues = z.input<typeof workingHoursSchema>;
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function WorkingHoursPanel({ ctx }: { ctx: PanelCtx }) {
  return <WorkingHoursCard key={vkey(ctx, 'workingHours.default')} ctx={ctx} />;
}

function WorkingHoursCard({ ctx }: { ctx: PanelCtx }) {
  const { t } = useTranslation();
  const key = 'workingHours.default';
  const entry = ctx.entries.get(key);
  const form = useZodForm(
    workingHoursSchema,
    (entry?.value ?? {
      days: [1, 2, 3, 4, 5, 6],
      start: '09:30',
      end: '18:30',
    }) as HoursValues,
  );
  const run = useSaver(ctx, key, 'start');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t('settings.hours.title')}
      description={t('settings.hours.hint')}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run({ ...v, days: [...v.days].sort((a, b) => a - b) }, form as never)}
        >
          <FormField<HoursValues>
            name="days"
            label={t('settings.hours.days')}
            render={(f) => (
              <Checkbox.Group
                value={f.value as number[]}
                onChange={(v) => f.onChange(v)}
                disabled={locked}
                options={DAYS.map((d) => ({ value: d, label: t(`settings.day.${d}`) }))}
              />
            )}
          />
          <div style={grid}>
            {(['start', 'end'] as const).map((name) => (
              <FormField<HoursValues>
                key={name}
                name={name}
                label={t(`settings.hours.${name}`)}
                render={(f, inv, id) => (
                  <TimePicker
                    id={id}
                    value={f.value ? dayjs(f.value as string, 'HH:mm') : null}
                    format="HH:mm"
                    minuteStep={5}
                    needConfirm={false}
                    allowClear={false}
                    disabled={locked}
                    status={inv ? 'error' : undefined}
                    onChange={(d) => f.onChange(d ? d.format('HH:mm') : '')}
                    onBlur={f.onBlur}
                    style={{ width: '100%' }}
                  />
                )}
              />
            ))}
          </div>
          <Typography.Paragraph type="secondary">
            {t('settings.hours.preview', {
              start: formatTime(dayjs(`2000-01-01T${form.watch('start') || '00:00'}`)),
              end: formatTime(dayjs(`2000-01-01T${form.watch('end') || '00:00'}`)),
            })}
          </Typography.Paragraph>
        </Form>
      )}
    </SettingShell>
  );
}

// ------------------------------------------------------------------ minimum app versions

type VersionValues = z.input<typeof semverSchema>;

function VersionCard({ ctx, flavor }: { ctx: PanelCtx; flavor: string }) {
  const { t } = useTranslation();
  const key = `app.minVersion.${flavor}`;
  const form = useZodForm(semverSchema, {
    version: String(ctx.entries.get(key)?.value ?? '0.0.0'),
  });
  const run = useSaver(ctx, key, 'version');
  return (
    <SettingShell
      ctx={ctx}
      settingKey={key}
      title={t(`settings.app.flavor.${flavor}`)}
      description={t('settings.app.hint')}
    >
      {(locked) => (
        <Form
          form={form}
          name={key}
          guardUnsaved={false}
          submitLabel={t('common.button.save')}
          submittingLabel={t('settings.saving')}
          onSubmit={(v) => run(v.version, form as never)}
        >
          <FormField<VersionValues>
            name="version"
            label={t('settings.app.min_version')}
            extra={t('settings.app.format_hint')}
            render={(f, inv, id) => (
              <Input
                id={id}
                {...f}
                value={f.value as string}
                disabled={locked}
                status={inv ? 'error' : undefined}
                inputMode="decimal"
                placeholder="1.2.0"
              />
            )}
          />
        </Form>
      )}
    </SettingShell>
  );
}

export function AppVersionsPanel({ ctx }: { ctx: PanelCtx }) {
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {APP_FLAVORS.map((f) => (
        <VersionCard key={vkey(ctx, `app.minVersion.${f}`)} ctx={ctx} flavor={f} />
      ))}
    </Space>
  );
}
