import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Checkbox, Empty, Input, List, Space, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { ErrorState } from '@/components/ErrorState';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { isIndianMobile } from '@/features/auth/schemas';
import { usePermission } from '@/hooks/usePermission';
import type { ClientContact } from './api';
import { FormDrawer, useMasterSave } from './shared';
import { formatMobile } from '@/lib/phone';

const emailOk = z.string().email();

export const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(2, vmsg('val.min_length', { n: 2 }))
    .max(100, vmsg('val.max_length', { n: 100 })),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === '' || isIndianMobile(v), 'val.mobile')
    .optional(),
  email: z
    .string()
    .trim()
    .max(120, vmsg('val.max_length', { n: 120 }))
    .refine((v) => v === '' || emailOk.safeParse(v).success, 'val.email')
    .optional(),
  isPrimary: z.boolean(),
});
type Values = z.input<typeof contactSchema>;

function ContactForm({
  clientId,
  editing,
  onDone,
  setDirty,
}: {
  clientId: string;
  editing: ClientContact | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useMasterSave();
  const form = useZodForm(contactSchema, {
    name: editing?.name ?? '',
    mobile: editing?.mobile ?? '',
    email: editing?.email ?? '',
    isPrimary: editing?.isPrimary ?? false,
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const onSubmit = async (v: z.output<typeof contactSchema>) => {
    const body = {
      name: v.name,
      mobile: v.mobile || (editing ? null : undefined),
      email: v.email || (editing ? null : undefined),
      isPrimary: v.isPrimary,
    };
    if (editing) await save('patch', `/clients/${clientId}/contacts/${editing.id}`, body);
    else await save('post', `/clients/${clientId}/contacts`, body);
    notify.success(t('masters.toast.saved'));
    onDone();
  };
  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="client-contact"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values> name="name" label={t('masters.client.contact.name')} />
      <FormField<Values>
        name="mobile"
        label={t('masters.client.contact.mobile')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            inputMode="tel"
            autoComplete="tel"
            status={invalid ? 'error' : undefined}
            value={(f.value as string) ?? ''}
            onChange={f.onChange}
            onBlur={f.onBlur}
          />
        )}
      />
      <FormField<Values> name="email" label={t('masters.client.contact.email')} />
      <FormField<Values>
        name="isPrimary"
        label=""
        render={(f) => (
          <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
            {t('masters.client.contact.primary')}
          </Checkbox>
        )}
      />
    </Form>
  );
}

/** Contacts of one client (add, edit, remove); exactly one is primary (the API keeps it so). */
export function ClientContacts({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const canManage = usePermission('clients.manage');
  const [drawer, setDrawer] = useState<{ editing: ClientContact | null } | null>(null);
  const query = useQuery({
    queryKey: ['masters', 'clients', clientId, 'contacts'],
    queryFn: async () => (await api.get<ClientContact[]>(`/clients/${clientId}/contacts`)).data,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/clients/${clientId}/contacts/${id}`),
    onSuccess: () => {
      notify.success(t('masters.toast.removed'));
      void qc.invalidateQueries({ queryKey: ['masters'] });
    },
  });

  if (query.isError && query.data === undefined)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <div>
      <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 8 }} wrap>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('masters.client.contacts')}
        </Typography.Title>
        {canManage && (
          <Button icon={<PlusOutlined />} onClick={() => setDrawer({ editing: null })}>
            {t('masters.client.contact.add')}
          </Button>
        )}
      </Space>
      <List
        loading={query.isPending}
        dataSource={query.data ?? []}
        locale={{ emptyText: <Empty description={t('masters.client.contact.empty')} /> }}
        renderItem={(c) => (
          <List.Item
            actions={
              canManage
                ? [
                    <Button
                      key="e"
                      size="small"
                      icon={<EditOutlined />}
                      aria-label={t('masters.action.edit')}
                      onClick={() => setDrawer({ editing: c })}
                    />,
                    <Button
                      key="d"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={t('masters.action.remove')}
                      loading={remove.isPending && remove.variables === c.id}
                      onClick={() =>
                        modal.confirm({
                          title: t('masters.client.contact.remove_title', { name: c.name }),
                          okText: t('masters.action.remove'),
                          cancelText: t('common.button.cancel'),
                          okButtonProps: { danger: true },
                          onOk: () => remove.mutateAsync(c.id).catch(() => undefined),
                        })
                      }
                    />,
                  ]
                : undefined
            }
          >
            <List.Item.Meta
              title={
                <Space>
                  {c.name}
                  {c.isPrimary && <Tag color="blue">{t('masters.client.contact.primary_tag')}</Tag>}
                </Space>
              }
              description={
                [formatMobile(c.mobile), c.email].filter(Boolean).join(' · ') || t('common.dash')
              }
            />
          </List.Item>
        )}
      />
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.client.contact.edit' : 'masters.client.contact.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <ContactForm
            clientId={clientId}
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </div>
  );
}
