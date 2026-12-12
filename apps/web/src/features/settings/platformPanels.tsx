import { Checkbox, Input, Space, TimePicker, Typography } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { type z } from 'zod';
import { formatTime } from '@/lib/dates';
import { Form, FormField, useZodForm } from '@/components/Form';
import { APP_FLAVORS, semverSchema, workingHoursSchema } from './registry';
import { SettingShell, grid, useSaver, vkey, type PanelCtx } from './panelKit';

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
