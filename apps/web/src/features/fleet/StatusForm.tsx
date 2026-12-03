import { DatePicker, Input, Radio } from 'antd';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { pickerDateFormat } from '@/lib/dates';
import { FLEET_STATUSES } from '../supply/api';
import { applySupplyErrors } from '../supply/forms';
import { LocationSelect } from '../masters/shared';
import { useSupplySave } from '../supply/api';
import type { FleetBoardRow } from './api';

export const statusSchema = z
  .object({
    status: z.enum(FLEET_STATUSES),
    range: z.tuple([z.string(), z.string()]),
    reason: z
      .string()
      .trim()
      .max(300, vmsg('val.max_length', { n: 300 }))
      .optional(),
    locationId: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const [from, to] = v.range;
    if (!!from !== !!to || (from && to && to < from))
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'val.invalid_date_range' });
    if (v.status !== 'AVAILABLE' && (v.reason ?? '').length < 3)
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: (v.reason ?? '').length === 0 ? 'val.required' : vmsg('val.min_length', { n: 3 }),
      });
  });
type Values = z.input<typeof statusSchema>;

/** Mark a vehicle available, on trip or under maintenance, for a date range (or until the next change). */
export function StatusForm({
  vehicle,
  onDone,
  setDirty,
}: {
  vehicle: FleetBoardRow;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(statusSchema, {
    status: 'MAINTENANCE',
    range: ['', ''],
    reason: '',
    locationId: '',
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const status = form.watch('status');

  const onSubmit = async (v: z.output<typeof statusSchema>) => {
    const [from, to] = v.range;
    const body = {
      status: v.status,
      // whole days: the first day from its start, the last day until its end
      fromAt: from ? dayjs(from).startOf('day').toISOString() : undefined,
      toAt: to ? dayjs(to).endOf('day').toISOString() : undefined,
      reason: v.reason || undefined,
      locationId: v.locationId || undefined,
    };
    try {
      await save('post', `/fleet/own/${vehicle.id}/status`, body);
      notify.success(t('fleet.toast.saved', { reg: vehicle.regNo }));
      onDone();
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="fleet-status"
      guardUnsaved={false}
      submitLabel={t('fleet.status.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<Values>
        name="status"
        label={t('fleet.status.field')}
        render={(f) => (
          <Radio.Group
            value={f.value}
            onChange={(e) => f.onChange(e.target.value)}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            {FLEET_STATUSES.map((s) => (
              <Radio key={s} value={s}>
                {t(`status.fleet_vehicle.${s.toLowerCase()}`)}
              </Radio>
            ))}
          </Radio.Group>
        )}
      />
      <FormField<Values>
        name="range"
        label={t('fleet.status.range')}
        extra={t('fleet.status.range_hint')}
        render={(f, invalid, id) => {
          const v = f.value as [string, string] | undefined;
          return (
            <DatePicker.RangePicker
              id={{ start: id }}
              format={pickerDateFormat}
              status={invalid ? 'error' : undefined}
              disabledDate={(d) => d.isBefore(dayjs(), 'day')}
              value={v?.[0] && v?.[1] ? [dayjs(v[0]), dayjs(v[1])] : null}
              onChange={(r) =>
                f.onChange(
                  r?.[0] && r[1]
                    ? [r[0].format('YYYY-MM-DD'), r[1].format('YYYY-MM-DD')]
                    : ['', ''],
                )
              }
              style={{ width: '100%' }}
            />
          );
        }}
      />
      <FormField<Values>
        name="reason"
        label={t(status === 'AVAILABLE' ? 'fleet.status.reason_optional' : 'fleet.status.reason')}
        render={(f, invalid, id) => (
          <Input.TextArea
            id={id}
            {...f}
            value={f.value as string}
            rows={2}
            maxLength={300}
            showCount
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="locationId"
        label={t('fleet.status.location')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange((v as string | undefined) ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={vehicle.currentLocation ? [{ ...vehicle.currentLocation, state: '' }] : []}
          />
        )}
      />
    </Form>
  );
}
