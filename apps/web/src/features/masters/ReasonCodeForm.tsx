import { Input, Select } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { REASON_TYPES, type ReasonCode } from './api';
import { applyConflictErrors, useMasterSave } from './shared';

const label = z
  .string()
  .trim()
  .min(1, 'val.required')
  .max(120, vmsg('val.max_length', { n: 120 }));

export const reasonCodeSchema = z.object({
  type: z.enum(REASON_TYPES, { errorMap: () => ({ message: 'val.select_required' }) }),
  code: z
    .string()
    .trim()
    .min(1, 'val.required')
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9_]{2,40}$/, 'val.reason_code_pattern')),
  label,
  labelHi: label,
});
type Values = z.input<typeof reasonCodeSchema>;

export function ReasonCodeForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: ReasonCode | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useMasterSave();
  const form = useZodForm(reasonCodeSchema, {
    type: editing?.type,
    code: editing?.code ?? '',
    label: editing?.label ?? '',
    labelHi: editing?.labelHi ?? '',
  } as Partial<Values>);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);

  const onSubmit = async (v: z.output<typeof reasonCodeSchema>) => {
    try {
      if (editing) {
        await save('patch', `/reason-codes/${editing.id}`, { label: v.label, labelHi: v.labelHi });
      } else {
        await save('post', '/reason-codes', v);
      }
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
      name="reason-code"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values>
        name="type"
        label={t('masters.reason.field.type')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            disabled={!!editing}
            status={invalid ? 'error' : undefined}
            options={REASON_TYPES.map((r) => ({
              value: r,
              label: t(`masters.reason.type.${r.toLowerCase()}`),
            }))}
            placeholder={t('masters.reason.type_placeholder')}
          />
        )}
      />
      <FormField<Values>
        name="code"
        label={t('masters.reason.field.code')}
        extra={t('masters.reason.code_hint')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            disabled={!!editing}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values> name="label" label={t('masters.reason.field.label_en')} />
      <FormField<Values>
        name="labelHi"
        label={t('masters.reason.field.label_hi')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            lang="hi"
            status={invalid ? 'error' : undefined}
          />
        )}
      />
    </Form>
  );
}
