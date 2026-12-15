import { DownloadOutlined, InboxOutlined, ShareAltOutlined } from '@ant-design/icons';
import { Alert, App, Button, Descriptions, Drawer, Flex, Select } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { DateInput } from '@/features/enquiries/fields';
import { useBp } from '@/hooks/useBp';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { formatDate, formatDateTime } from '@/lib/dates';
import { formatBytes } from '@/lib/upload';
import dayjs from 'dayjs';
import { absoluteLink, docKeys, useDocument, type DocumentRow, type SignedLink } from './api';
import { ShareLinkModal } from './ShareLinkModal';
import { ExpiryTag } from './ui';

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'val.required')
    .max(150, vmsg('val.max_length', { n: 150 })),
  docType: z.string().min(1, 'val.select_required'),
  expiresOn: z.string().optional().nullable(),
});
type Values = z.input<typeof schema>;

/** Opens a document through a short-lived signed link (audited by the server). */
export function useDocumentLinks() {
  const { t } = useTranslation();
  const [shared, setShared] = useState<{ link: SignedLink; title: string } | null>(null);
  const request = async (doc: Pick<DocumentRow, 'id'>): Promise<SignedLink | null> => {
    try {
      const link = (await api.get<SignedLink>(`/documents/${doc.id}/link`)).data;
      return { ...link, url: absoluteLink(link.url) };
    } catch {
      notify.error(t('documents.link_failed'));
      return null;
    }
  };
  const open = async (doc: DocumentRow) => {
    const link = await request(doc);
    if (!link) return;
    const a = document.createElement('a');
    a.href = link.url;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const share = async (doc: DocumentRow) => {
    const link = await request(doc);
    if (link) setShared({ link, title: doc.title });
  };
  const modal = (
    <ShareLinkModal
      link={shared?.link ?? null}
      title={shared?.title ?? ''}
      onClose={() => setShared(null)}
    />
  );
  return { open, share, modal };
}

export function DocumentDrawer({ id, onClose }: { id: string | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const docLabel = useOptionLabel('DOC_TYPE');
  const bp = useBp();
  const q = useDocument(id);
  const links = useDocumentLinks();
  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      width={bp === 'xs' ? '100%' : 520}
      title={t('documents.detail')}
      destroyOnHidden
    >
      <QueryState query={q}>
        {(d) => (
          <Flex vertical gap={16}>
            <Descriptions
              size="small"
              column={1}
              bordered
              items={[
                { key: 't', label: t('documents.field.title'), children: d.title },
                {
                  key: 'ty',
                  label: t('documents.field.type'),
                  children: docLabel(d.docType),
                },
                {
                  key: 'o',
                  label: t('documents.field.belongs'),
                  children: d.vendorId
                    ? t('documents.owner.vendor')
                    : d.clientId
                      ? t('documents.owner.client')
                      : t('documents.owner.none'),
                },
                {
                  key: 'f',
                  label: t('documents.field.file'),
                  children: `${d.file.fileName} (${formatBytes(d.file.sizeBytes)})`,
                },
                {
                  key: 'e',
                  label: t('documents.field.expires'),
                  children: d.expiresOn ? (
                    <>
                      <span>{formatDate(d.expiresOn)}</span> <ExpiryTag expiresOn={d.expiresOn} />
                    </>
                  ) : (
                    '-'
                  ),
                },
                {
                  key: 'c',
                  label: t('documents.field.added'),
                  children: formatDateTime(d.createdAt),
                },
              ]}
            />
            {d.archivedAt ? (
              <Alert
                type="info"
                showIcon
                message={t('documents.archived_note', { when: formatDateTime(d.archivedAt) })}
              />
            ) : (
              <>
                <Flex gap={8} wrap>
                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={() => void links.open(d)}
                  >
                    {t('documents.open')}
                  </Button>
                  <Button icon={<ShareAltOutlined />} onClick={() => void links.share(d)}>
                    {t('documents.share.action')}
                  </Button>
                </Flex>
                <EditForm doc={d} onDone={onClose} />
                <ArchiveButton doc={d} onDone={onClose} />
              </>
            )}
            {links.modal}
          </Flex>
        )}
      </QueryState>
    </Drawer>
  );
}

function EditForm({ doc, onDone }: { doc: DocumentRow; onDone: () => void }) {
  const { t } = useTranslation();
  const docTypes = useOptions('DOC_TYPE', { keep: doc.docType });
  const form = useZodForm(schema, {
    title: doc.title,
    docType: doc.docType,
    expiresOn: doc.expiresOn,
  });
  const save = useIdempotentMutation<object, unknown>({
    mutationFn: async (body, config) =>
      (await api.patch(`/documents/${doc.id}`, body, config)).data,
    invalidate: [docKeys.all as unknown as string[]],
  });
  return (
    <Form
      form={form}
      name="document-edit"
      submitLabel={t('documents.save')}
      guardUnsaved={false}
      onSubmit={async (v) => {
        await save.mutateAsync({
          title: v.title,
          docType: v.docType,
          expiresOn: v.expiresOn || null,
        });
        notify.success(t('documents.saved'));
        onDone();
      }}
    >
      <FormField<Values> name="title" label={t('documents.field.title')} />
      <FormField<Values>
        name="docType"
        label={t('documents.field.type')}
        render={(f, _i, id) => (
          <Select id={id} value={f.value} onChange={f.onChange} options={docTypes} />
        )}
      />
      <FormField<Values>
        name="expiresOn"
        label={t('documents.field.expires')}
        render={(f, _i, id) => (
          <DateInput
            id={id}
            value={f.value}
            onChange={f.onChange}
            onBlur={f.onBlur}
            min={dayjs().subtract(10, 'year')}
          />
        )}
      />
    </Form>
  );
}

function ArchiveButton({ doc, onDone }: { doc: DocumentRow; onDone: () => void }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const archive = useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) => (await api.delete(`/documents/${doc.id}`, config)).data,
    invalidate: [docKeys.all as unknown as string[]],
    onSuccess: () => {
      notify.success(t('documents.archived'));
      onDone();
    },
  });
  return (
    <Button
      danger
      icon={<InboxOutlined />}
      loading={archive.isPending}
      onClick={() =>
        modal.confirm({
          title: t('documents.archive_title'),
          content: t('documents.archive_body'),
          okText: t('documents.archive'),
          cancelText: t('common.button.cancel'),
          okButtonProps: { danger: true },
          onOk: () => archive.mutateAsync(),
        })
      }
      style={{ alignSelf: 'flex-start' }}
    >
      {t('documents.archive')}
    </Button>
  );
}
