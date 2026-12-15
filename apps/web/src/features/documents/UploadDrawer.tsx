import { InboxOutlined } from '@ant-design/icons';
import { Alert, Flex, Progress, Radio, Select, Typography, Upload } from 'antd';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useClientSearch } from '@/features/enquiries/api';
import { DateInput } from '@/features/enquiries/fields';
import { useVendorSearch } from '@/features/placements/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOptions } from '@/hooks/useOptions';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { checkFile, formatBytes } from '@/lib/upload';
import { DOC_EXT, DOC_MAX_MB, docKeys } from './api';

const schema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'val.required')
      .max(150, vmsg('val.max_length', { n: 150 })),
    docType: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
    ownerKind: z.enum(['VENDOR', 'CLIENT', 'NONE']),
    vendorId: z.string().optional(),
    clientId: z.string().optional(),
    expiresOn: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.ownerKind === 'VENDOR' && !v.vendorId)
      ctx.addIssue({ code: 'custom', path: ['vendorId'], message: 'val.select_required' });
    if (v.ownerKind === 'CLIENT' && !v.clientId)
      ctx.addIssue({ code: 'custom', path: ['clientId'], message: 'val.select_required' });
  });
type Values = z.input<typeof schema>;

export function UploadDrawer({
  open,
  onClose,
  presetVendorId,
}: {
  open: boolean;
  onClose: () => void;
  presetVendorId?: string;
}) {
  const { t } = useTranslation();
  return (
    <FormDrawer open={open} title={t('documents.upload.title')} onClose={onClose}>
      <UploadForm onClose={onClose} presetVendorId={presetVendorId} />
    </FormDrawer>
  );
}

function UploadForm({ onClose, presetVendorId }: { onClose: () => void; presetVendorId?: string }) {
  const { t } = useTranslation();
  const docTypes = useOptions('DOC_TYPE');
  const form = useZodForm(schema, {
    title: '',
    docType: undefined as unknown as Values['docType'],
    ownerKind: presetVendorId ? 'VENDOR' : 'NONE',
    vendorId: presetVendorId,
    clientId: undefined,
    expiresOn: undefined,
  });
  const fileRef = useRef<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [vq, setVq] = useState('');
  const [cq, setCq] = useState('');
  const ownerKind = form.watch('ownerKind');
  const vendors = useVendorSearch(useDebouncedValue(vq, 300));
  const clients = useClientSearch(useDebouncedValue(cq, 300));

  const upload = useIdempotentMutation<Record<string, string | undefined>, unknown>({
    mutationFn: async (vars, config) => {
      const fd = new FormData();
      const { fileKey: _k, ...fields } = vars;
      void _k;
      Object.entries(fields).forEach(([k, v]) => v && fd.append(k, v));
      fd.append('file', fileRef.current as File);
      return (
        await api.post('/documents', fd, {
          ...config,
          headers: { ...(config.headers ?? {}), 'Content-Type': 'multipart/form-data' },
          timeout: 120_000,
          onUploadProgress: (e) =>
            setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
        })
      ).data;
    },
    invalidate: [docKeys.all as unknown as string[]],
  });

  const pick = (f: File) => {
    const problem = checkFile(f, { exts: DOC_EXT, maxMb: DOC_MAX_MB });
    if (problem) {
      fileRef.current = null;
      setFile(null);
      setFileError(
        t(`documents.upload.err_${problem}`, { types: 'PDF, JPG, PNG, XLSX', max: DOC_MAX_MB }),
      );
    } else {
      fileRef.current = f;
      setFile(f);
      setFileError(null);
    }
  };

  const onSubmit = async (v: z.output<typeof schema>) => {
    if (!fileRef.current) {
      setFileError(t('documents.upload.err_missing'));
      return;
    }
    const f = fileRef.current;
    try {
      await upload.mutateAsync({
        title: v.title,
        docType: v.docType,
        ...(v.ownerKind === 'VENDOR' ? { vendorId: v.vendorId } : {}),
        ...(v.ownerKind === 'CLIENT' ? { clientId: v.clientId } : {}),
        expiresOn: v.expiresOn,
        fileKey: `${f.name}:${f.size}:${f.lastModified}`,
      });
    } finally {
      setProgress(null);
    }
    notify.success(t('documents.upload.done'));
    onClose();
  };

  return (
    <Form
      form={form}
      name="document-upload"
      submitLabel={t('documents.upload.submit')}
      submittingLabel={t('documents.upload.uploading')}
      onSubmit={onSubmit}
    >
      <Flex vertical gap={4} style={{ marginBottom: 16 }}>
        <Typography.Text id="doc-file-label">{t('documents.upload.file')}</Typography.Text>
        <Upload.Dragger
          accept={DOC_EXT.join(',')}
          maxCount={1}
          showUploadList={false}
          beforeUpload={(f) => {
            pick(f);
            return Upload.LIST_IGNORE;
          }}
          aria-labelledby="doc-file-label"
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p>{t('documents.upload.drop')}</p>
          <p className="ant-upload-hint">
            {t('documents.upload.rules', { types: 'PDF, JPG, PNG, XLSX', max: DOC_MAX_MB })}
          </p>
        </Upload.Dragger>
        {file && (
          <Typography.Text style={{ overflowWrap: 'anywhere' }}>
            {file.name} ({formatBytes(file.size)})
          </Typography.Text>
        )}
        {fileError && <Alert type="error" showIcon role="alert" message={fileError} />}
        {progress !== null && (
          <Progress percent={progress} aria-label={t('documents.upload.uploading')} />
        )}
      </Flex>
      <FormField<Values> name="title" label={t('documents.field.title')} />
      <FormField<Values>
        name="docType"
        label={t('documents.field.type')}
        render={(f, _i, id) => (
          <Select
            id={id}
            value={f.value}
            onChange={f.onChange}
            placeholder={t('documents.field.type_pick')}
            options={docTypes}
          />
        )}
      />
      <FormField<Values>
        name="ownerKind"
        label={t('documents.field.belongs')}
        render={(f) => (
          <Radio.Group
            value={f.value}
            onChange={(e) => f.onChange(e.target.value)}
            options={[
              { value: 'VENDOR', label: t('documents.owner.vendor') },
              { value: 'CLIENT', label: t('documents.owner.client') },
              { value: 'NONE', label: t('documents.owner.none') },
            ]}
          />
        )}
      />
      {ownerKind === 'VENDOR' && (
        <FormField<Values>
          name="vendorId"
          label={t('documents.field.vendor')}
          render={(f, _i, id) => (
            <Select
              id={id}
              showSearch
              filterOption={false}
              onSearch={setVq}
              value={f.value}
              onChange={f.onChange}
              loading={vendors.isFetching}
              placeholder={t('documents.field.vendor_pick')}
              options={(vendors.data ?? []).map((v) => ({ value: v.id, label: v.firm }))}
            />
          )}
        />
      )}
      {ownerKind === 'CLIENT' && (
        <FormField<Values>
          name="clientId"
          label={t('documents.field.client')}
          render={(f, _i, id) => (
            <Select
              id={id}
              showSearch
              filterOption={false}
              onSearch={setCq}
              value={f.value}
              onChange={f.onChange}
              loading={clients.isFetching}
              placeholder={t('documents.field.client_pick')}
              options={(clients.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
          )}
        />
      )}
      <FormField<Values>
        name="expiresOn"
        label={t('documents.field.expires')}
        extra={t('documents.field.expires_hint')}
        render={(f, _i, id) => (
          <DateInput
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            min={dayjs().subtract(10, 'year')}
          />
        )}
      />
    </Form>
  );
}
