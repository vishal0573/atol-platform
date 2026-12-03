import { Alert, Input, Modal, Select } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useClientSearch } from '@/features/enquiries/api';
import { DateTimeInput } from '@/features/enquiries/fields';
import { useEmployeeSearch } from '@/features/tasks/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { FOLLOWUP_KINDS, fuKeys, type FollowUp } from './api';

const schema = z.object({
  kind: z.enum(FOLLOWUP_KINDS),
  dueAt: z.string({ required_error: 'val.required' }).min(1, 'val.required'),
  note: z
    .string()
    .trim()
    .max(500, vmsg('val.max_length', { n: 500 }))
    .optional(),
  clientId: z.string().optional(),
  ownerId: z.string().optional(),
});
type Values = z.input<typeof schema>;

export function FollowUpDrawer({
  open,
  editing,
  defaultDate,
  onClose,
}: {
  open: boolean;
  editing: FollowUp | null;
  defaultDate: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormDrawer
      open={open}
      title={editing ? t('followups.edit') : t('followups.add')}
      onClose={onClose}
    >
      <FollowUpForm editing={editing} defaultDate={defaultDate} onClose={onClose} />
    </FormDrawer>
  );
}

/** Create or reschedule a follow-up. A due time in the past needs an explicit confirm (409 CONFIRMATION_REQUIRED). */
function FollowUpForm({
  editing,
  defaultDate,
  onClose,
}: {
  editing: FollowUp | null;
  defaultDate: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const canAssign = usePermission('tasks.reassign');
  const form = useZodForm(schema, {
    kind: editing?.kind ?? 'CALLBACK',
    dueAt: editing?.dueAt ?? dayjs(defaultDate).hour(10).minute(0).second(0).toISOString(),
    note: editing?.note ?? '',
    clientId: editing?.client?.id,
    ownerId: undefined,
  });
  const [pastValues, setPastValues] = useState<z.output<typeof schema> | null>(null);
  const [cq, setCq] = useState('');
  const [eq, setEq] = useState('');
  const clients = useClientSearch(useDebouncedValue(cq, 300));
  const employees = useEmployeeSearch(useDebouncedValue(eq, 300));

  const save = useIdempotentMutation<object, unknown>({
    mutationFn: async (body, config) =>
      editing
        ? (await api.patch(`/follow-ups/${editing.id}`, body, config)).data
        : (await api.post('/follow-ups', body, config)).data,
    invalidate: [fuKeys.all as unknown as string[]],
  });

  const submit = async (v: z.output<typeof schema>, confirmPast: boolean) => {
    const body = {
      dueAt: dayjs(v.dueAt).toISOString(),
      ...(v.note ? { note: v.note } : {}),
      ...(editing
        ? {}
        : {
            kind: v.kind,
            ...(v.clientId ? { clientId: v.clientId } : {}),
            ...(v.ownerId ? { ownerId: v.ownerId } : {}),
          }),
      ...(confirmPast ? { confirmPast: true } : {}),
    };
    try {
      await save.mutateAsync(body);
      notify.success(t(editing ? 'followups.saved' : 'followups.created'));
      onClose();
    } catch (e) {
      if (toAppError(e).code === 'CONFIRMATION_REQUIRED') {
        setPastValues(v);
        return;
      }
      throw e;
    }
  };

  return (
    <>
      <Form
        form={form}
        name="followup"
        submitLabel={t('followups.save')}
        onSubmit={(v) => submit(v, false)}
      >
        {!editing && (
          <FormField<Values>
            name="kind"
            label={t('followups.field.kind')}
            render={(f, _i, id) => (
              <Select
                id={id}
                value={f.value}
                onChange={f.onChange}
                options={FOLLOWUP_KINDS.map((k) => ({ value: k, label: t(`followups.kind.${k}`) }))}
              />
            )}
          />
        )}
        <FormField<Values>
          name="dueAt"
          label={t('followups.field.due')}
          extra={t('followups.reminder_hint')}
          render={(f, invalid, id) => (
            <DateTimeInput
              id={id}
              invalid={invalid}
              value={f.value as string}
              onChange={f.onChange}
              onBlur={f.onBlur}
              min={dayjs().subtract(1, 'year')}
            />
          )}
        />
        {!editing && (
          <FormField<Values>
            name="clientId"
            label={t('followups.field.client')}
            render={(f, _i, id) => (
              <Select
                id={id}
                allowClear
                showSearch
                filterOption={false}
                onSearch={setCq}
                value={f.value}
                onChange={f.onChange}
                loading={clients.isFetching}
                placeholder={t('followups.field.client_pick')}
                options={(clients.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
              />
            )}
          />
        )}
        {!editing && canAssign && (
          <FormField<Values>
            name="ownerId"
            label={t('followups.field.owner')}
            extra={t('followups.field.owner_hint')}
            render={(f, _i, id) => (
              <Select
                id={id}
                allowClear
                showSearch
                filterOption={false}
                onSearch={setEq}
                value={f.value}
                onChange={f.onChange}
                loading={employees.isFetching}
                placeholder={t('followups.field.owner_me')}
                options={(employees.data ?? []).map((e) => ({ value: e.id, label: e.name }))}
              />
            )}
          />
        )}
        <FormField<Values>
          name="note"
          label={t('followups.field.note')}
          render={(f, _i, id) => (
            <Input.TextArea {...f} value={f.value as string} id={id} rows={3} maxLength={520} />
          )}
        />
      </Form>
      <Modal
        open={!!pastValues}
        title={t('followups.past.title')}
        okText={t('followups.past.ok')}
        cancelText={t('followups.past.back')}
        confirmLoading={save.isPending}
        onCancel={() => setPastValues(null)}
        onOk={async () => {
          const v = pastValues;
          if (!v) return;
          try {
            await submit(v, true);
          } finally {
            setPastValues(null);
          }
        }}
      >
        <Alert type="warning" showIcon message={t('followups.past.body')} />
      </Modal>
    </>
  );
}
