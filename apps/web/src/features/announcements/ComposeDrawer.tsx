import { Alert, Checkbox, DatePicker, Input, Modal, Select, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useBranches } from '@/features/supply/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { AttachmentField } from './AttachmentField';
import { annKeys, BODY_MAX, TITLE_MAX } from './api';

const text = (max: number, required: boolean) => {
  const base = z
    .string()
    .trim()
    .max(max, vmsg('val.max_length', { n: max }));
  return required ? base.min(1, 'val.required') : base.optional();
};

const schema = z
  .object({
    title: text(TITLE_MAX, true),
    titleHi: text(TITLE_MAX, false),
    body: text(BODY_MAX, true),
    bodyHi: text(BODY_MAX, false),
    staff: z.boolean(),
    vendors: z.boolean(),
    vendorTypes: z.array(z.string()),
    branchIds: z.array(z.string()),
    publishAt: z.string().optional(),
    expiresAt: z.string().optional(),
    requireRead: z.boolean(),
    sendWhatsapp: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.staff && !v.vendors)
      ctx.addIssue({ code: 'custom', path: ['staff'], message: 'announcements.val.audience' });
    if (v.expiresAt && v.publishAt && dayjs(v.expiresAt).isBefore(dayjs(v.publishAt)))
      ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'val.invalid_date_range' });
    if (v.expiresAt && !v.publishAt && dayjs(v.expiresAt).isBefore(dayjs()))
      ctx.addIssue({ code: 'custom', path: ['expiresAt'], message: 'val.invalid_date_range' });
  });
type Values = z.input<typeof schema>;

const DEFAULTS: Values = {
  title: '',
  titleHi: '',
  body: '',
  bodyHi: '',
  staff: true,
  vendors: false,
  vendorTypes: [],
  branchIds: [],
  publishAt: undefined,
  expiresAt: undefined,
  requireRead: false,
  sendWhatsapp: false,
};

export const buildAnnouncementBody = (v: z.output<typeof schema>, confirmNoHindi: boolean) => ({
  title: v.title,
  ...(v.titleHi ? { titleHi: v.titleHi } : {}),
  body: v.body,
  ...(v.bodyHi ? { bodyHi: v.bodyHi } : {}),
  audience: {
    ...(v.staff ? { staff: { all: true } } : {}),
    ...(v.vendors
      ? { vendors: v.vendorTypes.length ? { types: v.vendorTypes } : { all: true } }
      : {}),
    ...(v.branchIds.length ? { branchIds: v.branchIds } : {}),
  },
  ...(v.publishAt ? { publishAt: dayjs(v.publishAt).toISOString() } : {}),
  ...(v.expiresAt ? { expiresAt: dayjs(v.expiresAt).toISOString() } : {}),
  requireRead: v.requireRead,
  sendWhatsapp: v.vendors ? v.sendWhatsapp : false,
  ...(confirmNoHindi ? { confirmNoHindi: true } : {}),
});

/** W-ANN-01 composer: EN and HI side by side; sending without Hindi asks for a confirmation (409 CONFIRMATION_REQUIRED). */
export function ComposeDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <FormDrawer open={open} title={t('announcements.compose.title')} onClose={onClose}>
      <ComposeForm onClose={onClose} />
    </FormDrawer>
  );
}

function ComposeForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const form = useZodForm(schema, DEFAULTS);
  const branches = useBranches();
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState<z.output<typeof schema> | null>(null);
  const vendors = form.watch('vendors');

  const send = useIdempotentMutation<object, { id: string }>({
    mutationFn: async (body, config) =>
      (await api.post<{ id: string }>('/announcements', body, config)).data,
    invalidate: [annKeys.all as unknown as string[]],
  });

  const submit = async (v: z.output<typeof schema>, confirmNoHindi: boolean) => {
    try {
      const created = await send.mutateAsync(buildAnnouncementBody(v, confirmNoHindi));
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        try {
          await api.post(`/announcements/${created.id}/attachment`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch {
          notify.warning(t('announcements.compose.attach_failed'));
        }
      }
      notify.success(
        t(
          v.publishAt && dayjs(v.publishAt).isAfter(dayjs())
            ? 'announcements.compose.scheduled'
            : 'announcements.compose.sent',
        ),
      );
      onClose();
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'CONFIRMATION_REQUIRED') {
        setPending(v);
        return;
      }
      throw e;
    }
  };

  return (
    <>
      <Form
        form={form}
        name="announcement"
        submitLabel={t('announcements.compose.send')}
        submittingLabel={t('announcements.compose.sending')}
        onSubmit={(v) => submit(v, false)}
        extra={null}
      >
        <FormField<Values>
          name="title"
          label={t('announcements.compose.title_en')}
          extra={t('announcements.compose.count', { n: TITLE_MAX })}
          render={(f, _i, id) => (
            <Input {...f} value={f.value as string} id={id} maxLength={TITLE_MAX + 20} />
          )}
        />
        <FormField<Values>
          name="body"
          label={t('announcements.compose.body_en')}
          render={(f, _i, id) => (
            <Input.TextArea
              {...f}
              value={f.value as string}
              id={id}
              rows={4}
              maxLength={BODY_MAX + 100}
            />
          )}
        />
        <FormField<Values>
          name="titleHi"
          label={t('announcements.compose.title_hi')}
          render={(f, _i, id) => (
            <Input
              {...f}
              value={f.value as string | undefined}
              id={id}
              lang="hi"
              maxLength={TITLE_MAX + 20}
            />
          )}
        />
        <FormField<Values>
          name="bodyHi"
          label={t('announcements.compose.body_hi')}
          extra={t('announcements.compose.hindi_hint')}
          render={(f, _i, id) => (
            <Input.TextArea
              {...f}
              value={f.value as string | undefined}
              id={id}
              lang="hi"
              rows={4}
              maxLength={BODY_MAX + 100}
            />
          )}
        />
        <Typography.Title level={5}>{t('announcements.compose.audience')}</Typography.Title>
        <FormField<Values>
          name="staff"
          label=""
          render={(f) => (
            <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('announcements.compose.aud_staff')}
            </Checkbox>
          )}
        />
        <FormField<Values>
          name="vendors"
          label=""
          render={(f) => (
            <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('announcements.compose.aud_vendors')}
            </Checkbox>
          )}
        />
        {vendors && (
          <>
            <FormField<Values>
              name="vendorTypes"
              label={t('announcements.compose.vendor_types')}
              render={(f, _i, id) => (
                <Select
                  id={id}
                  mode="multiple"
                  allowClear
                  value={f.value as string[]}
                  onChange={f.onChange}
                  placeholder={t('announcements.compose.vendor_types_all')}
                  options={['OWNER', 'BROKER', 'BROKER_OWNER'].map((v) => ({
                    value: v,
                    label: t(`announcements.vendor_type.${v}`),
                  }))}
                />
              )}
            />
            <FormField<Values>
              name="sendWhatsapp"
              label=""
              render={(f) => (
                <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
                  {t('announcements.compose.whatsapp')}
                </Checkbox>
              )}
            />
          </>
        )}
        <FormField<Values>
          name="branchIds"
          label={t('announcements.compose.branches')}
          extra={t('announcements.compose.branches_hint')}
          render={(f, _i, id) => (
            <Select
              id={id}
              mode="multiple"
              allowClear
              optionFilterProp="label"
              loading={branches.isPending}
              value={f.value as string[]}
              onChange={f.onChange}
              placeholder={t('announcements.compose.branches_all')}
              options={(branches.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
            />
          )}
        />
        <FormField<Values>
          name="publishAt"
          label={t('announcements.compose.publish_at')}
          extra={t('announcements.compose.publish_hint')}
          render={(f, _i, id) => (
            <DatePicker
              id={id}
              showTime={{ format: 'HH:mm' }}
              format="DD-MMM-YYYY HH:mm"
              style={{ width: '100%' }}
              disabledDate={(d) => d.isBefore(dayjs().startOf('day'))}
              value={f.value ? dayjs(f.value as string) : null}
              onChange={(d) => f.onChange(d ? d.toISOString() : undefined)}
            />
          )}
        />
        <FormField<Values>
          name="expiresAt"
          label={t('announcements.compose.expires_at')}
          render={(f, _i, id) => (
            <DatePicker
              id={id}
              showTime={{ format: 'HH:mm' }}
              format="DD-MMM-YYYY HH:mm"
              style={{ width: '100%' }}
              disabledDate={(d) => d.isBefore(dayjs().startOf('day'))}
              value={f.value ? dayjs(f.value as string) : null}
              onChange={(d) => f.onChange(d ? d.toISOString() : undefined)}
            />
          )}
        />
        <FormField<Values>
          name="requireRead"
          label=""
          render={(f) => (
            <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('announcements.compose.require_read')}
            </Checkbox>
          )}
        />
        <div style={{ marginBottom: 16 }}>
          <AttachmentField file={file} onChange={setFile} />
        </div>
      </Form>
      <Modal
        open={!!pending}
        title={t('announcements.compose.no_hindi_title')}
        okText={t('announcements.compose.no_hindi_ok')}
        cancelText={t('announcements.compose.no_hindi_back')}
        confirmLoading={send.isPending}
        onCancel={() => setPending(null)}
        onOk={async () => {
          const v = pending;
          if (!v) return;
          try {
            await submit(v, true);
          } finally {
            setPending(null);
          }
        }}
      >
        <Alert type="warning" showIcon message={t('announcements.compose.no_hindi_body')} />
      </Modal>
    </>
  );
}
