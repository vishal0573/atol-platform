import { DatePicker, Input, Radio, Switch } from 'antd';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { pickerDateFormat } from '@/lib/dates';
import { LocationSelect } from '../masters/shared';
import { useSupplySave, type VehicleRow } from './api';
import { applySupplyErrors } from './forms';
import { BranchSelect, VehicleTypeSelect, VendorSelect } from './ui';

const STANDARD = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;
const BH_SERIES = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/;
export const normalizeRegNo = (s: string) => s.replace(/[\s-]+/g, '').toUpperCase();

export const vehicleSchema = z
  .object({
    regNo: z
      .string()
      .trim()
      .min(1, 'val.required')
      .refine((v) => {
        const n = normalizeRegNo(v);
        return STANDARD.test(n) || BH_SERIES.test(n);
      }, 'val.invalid_reg_no'),
    vehicleTypeId: z.string().min(1, 'val.select_required'),
    source: z.enum(['VENDOR', 'OWN']),
    ownerVendorId: z.string().optional(),
    homeBranchId: z.string().optional(),
    currentLocationId: z.string().optional(),
    rcExpiry: z.string().optional(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.source === 'VENDOR' && !v.ownerVendorId)
      ctx.addIssue({ code: 'custom', path: ['ownerVendorId'], message: 'val.owner_required' });
    if (v.source === 'OWN' && !v.homeBranchId)
      ctx.addIssue({ code: 'custom', path: ['homeBranchId'], message: 'val.home_branch_required' });
  });
type Values = z.input<typeof vehicleSchema>;

export function VehicleForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: VehicleRow | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(vehicleSchema, {
    regNo: editing?.regNo ?? '',
    vehicleTypeId: editing?.vehicleTypeId ?? '',
    source: editing ? (editing.isOwnFleet ? 'OWN' : 'VENDOR') : 'VENDOR',
    ownerVendorId: editing?.ownerVendorId ?? '',
    homeBranchId: editing?.homeBranchId ?? '',
    currentLocationId: editing?.currentLocationId ?? '',
    rcExpiry: editing?.rcExpiry ? editing.rcExpiry.slice(0, 10) : '',
    isActive: editing?.isActive ?? true,
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const source = form.watch('source');

  const onSubmit = async (v: z.output<typeof vehicleSchema>) => {
    try {
      if (editing) {
        await save('patch', `/vehicles/${editing.id}`, {
          vehicleTypeId: v.vehicleTypeId,
          homeBranchId: v.homeBranchId || undefined,
          currentLocationId: v.currentLocationId || undefined,
          rcExpiry: v.rcExpiry || undefined,
          isActive: v.isActive,
        });
      } else {
        const own = v.source === 'OWN';
        await save('post', '/vehicles', {
          regNo: normalizeRegNo(v.regNo),
          vehicleTypeId: v.vehicleTypeId,
          isOwnFleet: own,
          ownerVendorId: own ? undefined : v.ownerVendorId,
          homeBranchId: v.homeBranchId || undefined,
          currentLocationId: v.currentLocationId || undefined,
          rcExpiry: v.rcExpiry || undefined,
        });
      }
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
      name="vehicle"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<Values>
        name="regNo"
        label={t('supply.vehicle.field.reg_no')}
        extra={t('supply.vehicle.reg_no_hint')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            disabled={!!editing}
            maxLength={20}
            autoCapitalize="characters"
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
          />
        )}
      />
      <FormField<Values>
        name="vehicleTypeId"
        label={t('supply.vehicle.field.type')}
        render={(f, invalid, id) => (
          <VehicleTypeSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange(v ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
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
          name="ownerVendorId"
          label={t('supply.vehicle.field.owner')}
          render={(f, invalid, id) => (
            <VendorSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange((v as string) ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
              excludeTypes={['BROKER']}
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
      <FormField<Values>
        name="currentLocationId"
        label={t('supply.vehicle.field.location')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange((v as string | undefined) ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={editing?.currentLocation ? [{ ...editing.currentLocation, state: '' }] : []}
          />
        )}
      />
      <FormField<Values>
        name="rcExpiry"
        label={t('supply.vehicle.field.rc_expiry')}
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
