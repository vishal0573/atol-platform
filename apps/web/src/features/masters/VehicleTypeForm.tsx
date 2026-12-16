import { UnitInputNumber } from '@/components/UnitInputNumber';
import { AutoComplete, Select } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { CARGO_CLASSES } from '@/features/enquiries/cargo';
import { useOptions } from '@/hooks/useOptions';
import { toNumber, type VehicleType } from './api';
import { applyConflictErrors, useMasterSave, useSimilarConfirm } from './shared';

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max, vmsg('val.max_length', { n: max }))
    .optional();

export const vehicleTypeSchema = z.object({
  category: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
  name: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(2, vmsg('val.min_length', { n: 2 }))
    .max(60, vmsg('val.max_length', { n: 60 })),
  lengthFt: z
    .number()
    .min(1, vmsg('val.min', { min: 1 }))
    .max(80, vmsg('val.max', { max: 80 }))
    .nullable()
    .optional(),
  body: opt(40),
  axle: opt(20),
  capacityT: z
    .number()
    .min(0.5, vmsg('val.min', { min: 0.5 }))
    .max(200, vmsg('val.max', { max: 200 }))
    .nullable()
    .optional(),
  widthFt: z
    .number()
    .min(1, vmsg('val.min', { min: 1 }))
    .max(99.9, vmsg('val.max', { max: 99.9 }))
    .nullable()
    .optional(),
  heightFt: z
    .number()
    .min(1, vmsg('val.min', { min: 1 }))
    .max(99.9, vmsg('val.max', { max: 99.9 }))
    .nullable()
    .optional(),
  cargoClass: z.enum(CARGO_CLASSES),
});
type Values = z.infer<typeof vehicleTypeSchema>;

export function VehicleTypeForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: VehicleType | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const categoryOptions = useOptions('VEHICLE_CATEGORY', { keep: editing?.category });
  const bodyOptions = useOptions('VEHICLE_BODY', { value: 'name' });
  const axleOptions = useOptions('VEHICLE_AXLE', { value: 'name' });
  const save = useMasterSave();
  const confirmSimilar = useSimilarConfirm();
  const form = useZodForm(vehicleTypeSchema, {
    category: editing?.category,
    name: editing?.name ?? '',
    lengthFt: toNumber(editing?.lengthFt),
    body: editing?.body ?? '',
    axle: editing?.axle ?? '',
    capacityT: toNumber(editing?.capacityT),
    widthFt: toNumber(editing?.widthFt),
    heightFt: toNumber(editing?.heightFt),
    cargoClass: editing?.cargoClass ?? 'STANDARD',
  } as Partial<Values>);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);

  const onSubmit = async (v: z.output<typeof vehicleTypeSchema>) => {
    const common = {
      name: v.name,
      lengthFt: v.lengthFt ?? (editing ? null : undefined),
      body: v.body || (editing ? null : undefined),
      axle: v.axle || (editing ? null : undefined),
      capacityT: v.capacityT ?? (editing ? null : undefined),
      widthFt: v.widthFt ?? (editing ? null : undefined),
      heightFt: v.heightFt ?? (editing ? null : undefined),
      cargoClass: v.cargoClass,
    };
    try {
      const saved = await confirmSimilar((c) => {
        const flag = c ? { confirmSimilar: true } : {};
        return editing
          ? save('patch', `/vehicle-types/${editing.id}`, { ...common, ...flag })
          : save('post', '/vehicle-types', { category: v.category, ...common, ...flag });
      });
      if (!saved) return;
      notify.success(t('masters.toast.saved'));
      onDone();
    } catch (e) {
      if (applyConflictErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="vehicle-type"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values>
        name="category"
        label={t('masters.vehicle.field.category')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            disabled={!!editing}
            status={invalid ? 'error' : undefined}
            options={categoryOptions}
            placeholder={t('masters.vehicle.category_placeholder')}
          />
        )}
      />
      <FormField<Values>
        name="name"
        label={t('masters.vehicle.field.name')}
        extra={t('masters.vehicle.name_hint')}
      />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <FormField<Values>
          name="lengthFt"
          label={t('masters.vehicle.field.length')}
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              min={1}
              max={80}
              precision={1}
              unit={t('masters.unit.ft')}
              inputMode="decimal"
              style={{ width: '100%' }}
            />
          )}
        />
        <FormField<Values>
          name="capacityT"
          label={t('masters.vehicle.field.capacity')}
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              min={0.5}
              max={200}
              precision={1}
              unit={t('masters.unit.tonne')}
              inputMode="decimal"
              style={{ width: '100%' }}
            />
          )}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <FormField<Values>
          name="widthFt"
          label={t('masters.vehicle.field.width')}
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              min={1}
              max={99.9}
              precision={1}
              unit={t('masters.unit.ft')}
              inputMode="decimal"
              style={{ width: '100%' }}
            />
          )}
        />
        <FormField<Values>
          name="heightFt"
          label={t('masters.vehicle.field.height')}
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              min={1}
              max={99.9}
              precision={1}
              unit={t('masters.unit.ft')}
              inputMode="decimal"
              style={{ width: '100%' }}
            />
          )}
        />
      </div>
      <FormField<Values>
        name="cargoClass"
        label={t('masters.vehicle.field.cargo_class')}
        extra={t('masters.vehicle.cargo_class_hint')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            options={CARGO_CLASSES.map((c) => ({ value: c, label: t(`enq.cargo.classes.${c}`) }))}
          />
        )}
      />
      <FormField<Values>
        name="body"
        label={t('masters.vehicle.field.body')}
        render={(f, invalid, id) => (
          <AutoComplete
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            options={bodyOptions}
            filterOption={(input, o) =>
              `${o?.value ?? ''} ${typeof o?.label === 'string' ? o.label : ''}`
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="axle"
        label={t('masters.vehicle.field.axle')}
        render={(f, invalid, id) => (
          <AutoComplete
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            options={axleOptions}
            filterOption={(input, o) =>
              `${o?.value ?? ''} ${typeof o?.label === 'string' ? o.label : ''}`
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            status={invalid ? 'error' : undefined}
          />
        )}
      />
    </Form>
  );
}
