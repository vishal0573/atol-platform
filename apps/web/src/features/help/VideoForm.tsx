import { UploadOutlined } from '@ant-design/icons';
import { Button, Checkbox, Flex, Input, Progress, Select, Typography, Upload } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { checkFile, formatBytes } from '@/lib/upload';
import { helpKeys, type HelpVideo } from './api';

export const VIDEO_MAX_MB = 100;
const VIDEO_EXT = ['.mp4'] as const;

const schema = z.object({
  screenKey: z
    .string()
    .trim()
    .min(1, 'val.required')
    .max(60, vmsg('val.max_length', { n: 60 })),
  language: z.enum(['EN', 'HI']),
  title: z
    .string()
    .trim()
    .min(1, 'val.required')
    .max(120, vmsg('val.max_length', { n: 120 })),
  url: z
    .string()
    .trim()
    .max(300, vmsg('val.max_length', { n: 300 }))
    .refine((v) => v === '' || /^https:\/\/\S+$/i.test(v), 'help.admin.url_https')
    .optional(),
  isActive: z.boolean(),
});
type Values = z.input<typeof schema>;

/** Add or edit a help video row (hosted https link and/or an uploaded MP4 up to 100 MB). Content admins only. */
export function VideoFormDrawer({
  open,
  video,
  onClose,
}: {
  open: boolean;
  video: HelpVideo | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormDrawer
      open={open}
      title={video ? t('help.admin.edit') : t('help.admin.add')}
      onClose={onClose}
    >
      <VideoForm video={video} onClose={onClose} />
    </FormDrawer>
  );
}

function VideoForm({ video, onClose }: { video: HelpVideo | null; onClose: () => void }) {
  const { t } = useTranslation();
  const form = useZodForm(schema, {
    screenKey: video?.screenKey ?? '',
    language: video?.language ?? 'EN',
    title: video?.title ?? '',
    url: video?.url ?? '',
    isActive: video?.isActive ?? true,
  });
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const save = useIdempotentMutation<object, { id: string }>({
    mutationFn: async (body, config) =>
      video
        ? (await api.patch<{ id: string }>(`/help-videos/${video.id}`, body, config)).data
        : (await api.post<{ id: string }>('/help-videos', body, config)).data,
    invalidate: [helpKeys.all as unknown as string[]],
  });

  const onSubmit = async (v: z.output<typeof schema>) => {
    const url = v.url?.trim() ? v.url.trim() : undefined;
    const body = video
      ? { title: v.title, url: url ?? null, isActive: v.isActive }
      : { screenKey: v.screenKey, language: v.language, title: v.title, url, isActive: v.isActive };
    const saved = await save.mutateAsync(body);
    if (file) {
      const fd = new FormData();
      fd.append('file', file);
      setProgress(0);
      try {
        await api.post(`/help-videos/${saved.id}/file`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 10 * 60_000,
          onUploadProgress: (e) =>
            setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
        });
      } catch {
        notify.warning(t('help.admin.upload_failed'));
      } finally {
        setProgress(null);
      }
    }
    notify.success(t('help.admin.saved'));
    onClose();
  };

  return (
    <Form form={form} name="help-video" submitLabel={t('help.admin.save')} onSubmit={onSubmit}>
      <FormField<Values>
        name="screenKey"
        label={t('help.admin.screen_key')}
        extra={t('help.admin.screen_key_hint')}
        render={(f, _i, id) => (
          <Input {...f} value={f.value as string} id={id} disabled={!!video} placeholder="V-W-01" />
        )}
      />
      <FormField<Values>
        name="language"
        label={t('help.admin.language')}
        render={(f, _i, id) => (
          <Select
            id={id}
            value={f.value}
            onChange={f.onChange}
            disabled={!!video}
            options={[
              { value: 'EN', label: 'English' },
              { value: 'HI', label: 'हिन्दी' },
            ]}
          />
        )}
      />
      <FormField<Values> name="title" label={t('help.admin.title')} />
      <FormField<Values>
        name="url"
        label={t('help.admin.url')}
        extra={t('help.admin.url_hint')}
        render={(f, _i, id) => <Input {...f} value={f.value as string} id={id} inputMode="url" />}
      />
      <Flex vertical gap={4} style={{ marginBottom: 16 }}>
        <Typography.Text>{t('help.admin.file')}</Typography.Text>
        <Upload
          accept=".mp4,video/mp4"
          maxCount={1}
          showUploadList={false}
          beforeUpload={(f) => {
            const p = checkFile(f, { exts: VIDEO_EXT, maxMb: VIDEO_MAX_MB });
            if (p)
              notify.error(t(`documents.upload.err_${p}`, { types: 'MP4', max: VIDEO_MAX_MB }));
            else setFile(f);
            return Upload.LIST_IGNORE;
          }}
        >
          <Button icon={<UploadOutlined />}>{t('help.admin.choose_file')}</Button>
        </Upload>
        {file && (
          <Typography.Text style={{ overflowWrap: 'anywhere' }}>
            {file.name} ({formatBytes(file.size)})
          </Typography.Text>
        )}
        {video?.hasFile && !file && (
          <Typography.Text type="secondary">{t('help.admin.has_file')}</Typography.Text>
        )}
        {progress !== null && <Progress percent={progress} />}
      </Flex>
      <FormField<Values>
        name="isActive"
        label=""
        render={(f) => (
          <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
            {t('help.admin.active')}
          </Checkbox>
        )}
      />
    </Form>
  );
}
