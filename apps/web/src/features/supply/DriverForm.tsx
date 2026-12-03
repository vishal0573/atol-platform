import { DatePicker, Input, Radio, Switch } from 'antd';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { pickerDateFormat } from '@/lib/dates';
import { useSupplySave, type DriverRow } from './api';
import { applySupplyErrors, mobileField, nameField, nationalMobile } from './forms';
import { BranchSelect, VendorSelect } from './ui';

export const driverSchema = z
  .object({
    name: nameField,
    mobile: mobileField,
    licenceNo: z
      .string()
      .trim()
      .max(30, vmsg('val.max_length', { n: 30 }))
      .optional(),
    licenceExpiry: z.string().optional(),
    source: z.enum(['VENDOR', 'OWN']),
    vendorId: z.string().optional(),
    homeBranchId: z.string().optional(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.source === 'VENDOR' && !v.vendorId)
      ctx.addIssue({ code: 'custom', path: ['vendorId'], message: 'val.owner_required' });
    if (v.source === 'OWN' && !v.homeBranchId)
      ctx.addIssue({ code: 'custom', path: ['homeBranchId'], message: 'val.home_branch_required' });
  });
type Values = z.input<typeof driverSchema>;

export function DriverForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: DriverRow | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(driverSchema, {
    name: editing?.name ?? '',
    mobile: editing ? editing.mobile.replace(/^91(?=\d{10}$)/, '') : '',
    licenceNo: editing?.licenceNo ?? '',
    licenceExpiry: editing?.licenceExpiry ? editing.licenceExpiry.slice(0, 10) : '',
    source: editing?.isOwnFleet ? 'OWN' : 'VENDOR',
    vendorId: editing?.vendorId ?? '',
    homeBranchId: editing?.homeBranchId ?? '',
    isActive: editing?.isActive ?? true,
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const source = form.watch('source');

  const onSubmit = async (v: z.output<typeof driverSchema>) => {
    const common = {
      name: v.name,
      mobile: nationalMobile(v.mobile),
      licenceNo: v.licenceNo || undefined,
      licenceExpiry: v.licenceExpiry || undefined,
      homeBranchId: v.homeBranchId || undefined,
    };
    try {
      if (editing)
        await save('patch', `/drivers/${editing.id}`, { ...common, isActive: v.isActive });
      else
        await save('post', '/drivers', {
          ...common,
          isOwnFleet: v.source === 'OWN',
          vendorId: v.source === 'VENDOR' ? v.vendorId : undefined,
        });
      notify.success(t('supply.toast.saved'));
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
      name="driver"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<Values> name="name" label={t('supply.driver.field.name')} />
      <FormField<Values>
        name="mobile"
        label={t('supply.driver.field.mobile')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            inputMode="tel"
            maxLength={16}
            prefix="+91"
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="licenceNo"
        label={t('supply.driver.field.licence_no')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            maxLength={30}
            autoCapitalize="characters"
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
          />
        )}
      />
      <FormField<Values>
        name="licenceExpiry"
        label={t('supply.driver.field.licence_expiry')}
        render={(f, invalid, id) => (
          <DatePicker
            id={id}
            format={pickerDateFormat}
            status={invalid ? 'error' : undefined}
            value={f.value ? dayjs(f.value as string) : null}
            onChange={(d) => f.onChange(d ? d.format('YYYY-MM-DD') : '')}
            onBlur={f.onBlur}
            style={{ width: '100%' }}
          />
        )}
      />
      {!editing && (
        <FormField<Values>
          name="source"
          label={t('supply.vehicle.field.source')}
          render={(f) => (
            <Radio.Group value={f.value} onChange={(e) => f.onChange(e.target.value)}>
              <Radio value="VENDOR">{t('supply.vehicle.source.VENDOR')}</Radio>
              <Radio value="OWN">{t('supply.vehicle.source.OWN')}</Radio>
            </Radio.Group>
          )}
        />
      )}
      {!editing && source === 'VENDOR' && (
        <FormField<Values>
          name="vendorId"
          label={t('supply.driver.field.vendor')}
          render={(f, invalid, id) => (
            <VendorSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange((v as string) ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
      )}
      {(source === 'OWN' || editing?.isOwnFleet) && (
        <FormField<Values>
          name="homeBranchId"
          label={t('supply.vehicle.field.home_branch')}
          render={(f, invalid, id) => (
            <BranchSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange(v ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
      )}
      {editing && (
        <FormField<Values>
          name="isActive"
          label={t('supply.field.active')}
          render={(f) => <Switch checked={!!f.value} onChange={f.onChange} />}
        />
      )}
    </Form>
  );
}
