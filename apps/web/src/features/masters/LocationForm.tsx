import { AutoComplete, InputNumber, Select } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { useOptions } from '@/hooks/useOptions';
import { PIN_PATTERN, PinField, type PinLookup } from '@/components/PinField';
import { toNumber, type Location } from './api';
import { applyConflictErrors, titleCase, useMasterSave, useSimilarConfirm } from './shared';

export const locationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(2, vmsg('val.min_length', { n: 2 }))
    .max(100, vmsg('val.max_length', { n: 100 })),
  state: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(2, vmsg('val.min_length', { n: 2 }))
    .max(60, vmsg('val.max_length', { n: 60 })),
  district: z
    .string()
    .trim()
    .max(100, vmsg('val.max_length', { n: 100 }))
    .optional(),
  pin: z
    .string()
    .trim()
    .refine((v) => v === '' || PIN_PATTERN.test(v), 'val.invalid_pin')
    .optional(),
  lat: z
    .number()
    .min(6, vmsg('val.min', { min: 6 }))
    .max(38, vmsg('val.max', { max: 38 }))
    .nullable()
    .optional(),
  lng: z
    .number()
    .min(68, vmsg('val.min', { min: 68 }))
    .max(98, vmsg('val.max', { max: 98 }))
    .nullable()
    .optional(),
  aliases: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(100, vmsg('val.max_length', { n: 100 })),
    )
    .max(20, vmsg('val.max_items', { n: 20 })),
});
type Values = z.infer<typeof locationSchema>;

export interface LocationFormProps {
  editing: Location | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}

export function LocationForm({ editing, onDone, setDirty }: LocationFormProps) {
  const { t } = useTranslation();
  const stateOptions = useOptions('STATE', { value: 'name', keep: editing?.state });
  const save = useMasterSave();
  const confirmSimilar = useSimilarConfirm();
  const form = useZodForm(locationSchema, {
    name: editing?.name ?? '',
    state: editing?.state ?? '',
    district: editing?.district ?? '',
    pin: editing?.pin ?? '',
    lat: toNumber(editing?.lat),
    lng: toNumber(editing?.lng),
    aliases: editing?.aliases ?? [],
  });
  const dirty = form.formState.isDirty;
  useEffect(() => setDirty(dirty), [dirty, setDirty]);

  const onResolved = (r: PinLookup) => {
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    form.setValue('state', titleCase(r.state), opts);
    form.setValue('district', titleCase(r.district), opts);
    if (!form.getValues('name')) form.setValue('name', titleCase(r.city), opts);
  };

  const onSubmit = async (v: z.output<typeof locationSchema>) => {
    const body = {
      name: v.name,
      state: v.state,
      district: v.district || (editing ? null : undefined),
      pin: v.pin || (editing ? null : undefined),
      lat: v.lat ?? (editing ? null : undefined),
      lng: v.lng ?? (editing ? null : undefined),
      aliases: v.aliases,
    };
    try {
      const saved = editing
        ? await save('patch', `/locations/${editing.id}`, body)
        : await confirmSimilar((c) =>
            save('post', '/locations', c ? { ...body, confirmSimilar: true } : body),
          );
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
      name="location"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values> name="name" label={t('masters.location.field.name')} />
      <FormField<Values>
        name="pin"
        label={t('masters.location.field.pin')}
        render={(f, invalid, id) => (
          <PinField
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            invalid={invalid}
            onResolved={onResolved}
          />
        )}
      />
      <FormField<Values>
        name="state"
        label={t('masters.location.field.state')}
        render={(f, invalid, id) => (
          <AutoComplete
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            options={stateOptions}
            filterOption={(input, o) =>
              `${o?.value ?? ''} ${typeof o?.label === 'string' ? o.label : ''}`
                .toLowerCase()
                .includes(input.toLowerCase())
            }
          />
        )}
      />
      <FormField<Values> name="district" label={t('masters.location.field.district')} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <FormField<Values>
          name="lat"
          label={t('masters.location.field.lat')}
          render={(f, invalid, id) => (
            <InputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              step={0.0001}
              style={{ width: '100%' }}
              inputMode="decimal"
            />
          )}
        />
        <FormField<Values>
          name="lng"
          label={t('masters.location.field.lng')}
          render={(f, invalid, id) => (
            <InputNumber
              id={id}
              value={f.value as number | null}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              step={0.0001}
              style={{ width: '100%' }}
              inputMode="decimal"
            />
          )}
        />
      </div>
      <FormField<Values>
        name="aliases"
        label={t('masters.location.field.aliases')}
        extra={t('masters.location.aliases_hint')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            mode="tags"
            maxCount={20}
            value={f.value as string[]}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            tokenSeparators={[',', ';']}
            open={false}
            suffixIcon={null}
            placeholder={t('masters.location.aliases_placeholder')}
          />
        )}
      />
    </Form>
  );
}
