import { Alert, Button, Input, InputNumber, Select } from 'antd';
import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { BranchSelect } from '@/features/supply/ui';
import { RoleSelect } from './RoleSelect';
import {
  FREQUENCIES,
  WINDOWS,
  useKinds,
  useSaveSchedule,
  type Schedule,
  type ScheduleInput,
} from './api';
import { scheduleSchema, type ScheduleOutput, type ScheduleValues } from './schema';

/** Create or edit a report schedule (W-RPT-03). Roles, not people: each recipient gets the report with their own rights. */
export function ScheduleForm({
  item,
  onDone,
  setDirty,
}: {
  item?: Schedule;
  onDone: () => void;
  setDirty?: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const kinds = useKinds();
  const save = useSaveSchedule(item?.id);
  const form = useZodForm(scheduleSchema, {
    name: item?.name ?? '',
    report: item?.report ?? '',
    frequency: item?.cadence?.frequency ?? 'WEEKLY',
    time: item?.cadence?.time ?? '07:30',
    weekday: item?.cadence?.weekday ?? 1,
    dayOfMonth: item?.cadence?.dayOfMonth ?? 1,
    window: item?.window ?? 'last7',
    roles: item?.roles ?? [],
    branchId: item?.filters.branchId ?? undefined,
  } as ScheduleValues);
  const frequency = useWatch({ control: form.control, name: 'frequency' });
  useEffect(() => setDirty?.(form.formState.isDirty), [form.formState.isDirty, setDirty]);

  const submit = async (v: ScheduleOutput) => {
    const body: ScheduleInput = {
      name: v.name,
      report: v.report,
      frequency: v.frequency as ScheduleInput['frequency'],
      time: v.time,
      ...(v.frequency === 'WEEKLY' ? { weekday: v.weekday } : {}),
      ...(v.frequency === 'MONTHLY' ? { dayOfMonth: v.dayOfMonth } : {}),
      window: v.window,
      roles: v.roles,
      ...(v.branchId ? { branchId: v.branchId } : {}),
    };
    await save.mutateAsync(body);
    notify.success(t('schedules.saved'));
    setDirty?.(false);
    onDone();
  };

  return (
    <Form<ScheduleValues, ScheduleOutput>
      name="schedule"
      form={form}
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      onSubmit={submit}
      extra={<Button onClick={onDone}>{t('common.button.cancel')}</Button>}
    >
      {kinds.isError && (
        <Alert
          type="warning"
          showIcon
          message={t('schedules.kinds_error')}
          style={{ marginBottom: 12 }}
        />
      )}
      <FormField<ScheduleValues>
        name="name"
        label={t('schedules.field.name')}
        render={(f, invalid, id) => (
          <Input
            {...f}
            id={id}
            value={String(f.value ?? '')}
            status={invalid ? 'error' : undefined}
            maxLength={120}
          />
        )}
      />
      <FormField<ScheduleValues>
        name="report"
        label={t('schedules.field.report')}
        extra={item ? t('schedules.report_note') : undefined}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={(f.value as string) || undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            loading={kinds.isPending}
            disabled={!!item}
            placeholder={t('schedules.pick_report')}
            options={(kinds.data ?? []).map((k) => ({
              value: k.key,
              label: `${t(`schedules.kind.${k.key}`, { defaultValue: k.key })}${k.hasAttachment ? ` (${t('schedules.with_excel')})` : ''}`,
            }))}
          />
        )}
      />
      <div className="ai-grid">
        <FormField<ScheduleValues>
          name="frequency"
          label={t('schedules.field.frequency')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              value={f.value as string}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              options={FREQUENCIES.map((x) => ({ value: x, label: t(`schedules.freq.${x}`) }))}
            />
          )}
        />
        {frequency === 'WEEKLY' && (
          <FormField<ScheduleValues>
            name="weekday"
            label={t('schedules.field.weekday')}
            render={(f, invalid, id) => (
              <Select
                id={id}
                value={typeof f.value === 'number' ? f.value : undefined}
                onChange={f.onChange}
                onBlur={f.onBlur}
                status={invalid ? 'error' : undefined}
                options={[1, 2, 3, 4, 5, 6, 7].map((d) => ({
                  value: d,
                  label: t(`schedules.weekday.${d}`),
                }))}
              />
            )}
          />
        )}
        {frequency === 'MONTHLY' && (
          <FormField<ScheduleValues>
            name="dayOfMonth"
            label={t('schedules.field.day_of_month')}
            extra={t('schedules.day_of_month_hint')}
            render={(f, invalid, id) => (
              <InputNumber
                id={id}
                min={1}
                max={28}
                precision={0}
                style={{ width: '100%' }}
                status={invalid ? 'error' : undefined}
                value={typeof f.value === 'number' ? f.value : null}
                onChange={(n) => f.onChange(n)}
                onBlur={f.onBlur}
              />
            )}
          />
        )}
        <FormField<ScheduleValues>
          name="time"
          label={t('schedules.field.time')}
          extra={t('schedules.time_hint')}
          render={(f, invalid, id) => (
            <Input
              id={id}
              type="time"
              value={String(f.value ?? '')}
              onChange={(e) => f.onChange(e.target.value)}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
            />
          )}
        />
        <FormField<ScheduleValues>
          name="window"
          label={t('schedules.field.window')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              value={f.value as string}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              options={WINDOWS.map((w) => ({ value: w, label: t(`schedules.window.${w}`) }))}
            />
          )}
        />
      </div>
      <FormField<ScheduleValues>
        name="roles"
        label={t('schedules.field.roles')}
        extra={t('schedules.roles_hint')}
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
      <FormField<ScheduleValues>
        name="branchId"
        label={t('schedules.field.branch')}
        extra={t('schedules.branch_hint')}
        render={(f, invalid, id) => (
          <BranchSelect
            id={id}
            value={(f.value as string | undefined) || undefined}
            onChange={(v) => f.onChange(v ?? undefined)}
            onBlur={f.onBlur}
            invalid={invalid}
            placeholder={t('schedules.all_branches')}
          />
        )}
      />
    </Form>
  );
}
