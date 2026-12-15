import { InputNumber, Input } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { applyConflictErrors, useMasterSave } from './shared';
import type { ListOption } from './api';

const label = z
  .string()
  .trim()
  .min(1, 'val.required')
  .max(120, vmsg('val.max_length', { n: 120 }));

export const listOptionSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(
      z.union([z.literal(''), z.string().regex(/^[A-Z0-9_]{2,40}$/, 'val.reason_code_pattern')]),
    ),
  label,
  labelHi: label,
  sortOrder: z.number().int().min(0).max(100000).nullable().optional(),
});
type Values = z.input<typeof listOptionSchema>;

/** Add (open lists only) or edit one value. The code is set once and never changes. */
export function ListOptionForm({
  listKey,
  editing,
  onDone,
  setDirty,
}: {
  listKey: string;
  editing: ListOption | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useMasterSave();
  const form = useZodForm(listOptionSchema, {
    code: editing?.code ?? '',
    label: editing?.label ?? '',
    labelHi: editing?.labelHi ?? '',
    sortOrder: editing?.sortOrder ?? null,
  } as Partial<Values>);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);

  const onSubmit = async (v: z.output<typeof listOptionSchema>) => {
    try {
      const sortOrder = v.sortOrder ?? undefined;
      if (editing) {
        await save('patch', `/list-options/${editing.id}`, {
          label: v.label,
          labelHi: v.labelHi,
          sortOrder,
        });
      } else {
        if (!v.code) {
          form.setError('code', { type: 'validate', message: 'val.required' });
          return;
        }
        await save('post', '/list-options', {
          listKey,
          code: v.code,
          label: v.label,
          labelHi: v.labelHi,
          sortOrder,
        });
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
      name="list-option"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values>
        name="code"
        label={t('masters.lists.field.code')}
        extra={editing ? undefined : t('masters.lists.code_hint')}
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
      <FormField<Values> name="label" label={t('masters.lists.field.label_en')} />
      <FormField<Values>
        name="labelHi"
        label={t('masters.lists.field.label_hi')}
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
      <FormField<Values>
        name="sortOrder"
        label={t('masters.lists.field.order')}
        extra={t('masters.lists.order_hint')}
        render={(f, invalid, id) => (
          <InputNumber
            id={id}
            value={f.value as number | null}
            onChange={f.onChange}
            onBlur={f.onBlur}
            min={0}
            max={100000}
            precision={0}
            inputMode="numeric"
            status={invalid ? 'error' : undefined}
            style={{ width: '100%' }}
          />
        )}
      />
    </Form>
  );
}
