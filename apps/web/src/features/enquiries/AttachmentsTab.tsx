import { DownloadOutlined, PaperClipOutlined } from '@ant-design/icons';
import { Button, Empty, List, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { formatBytes } from '@/lib/upload';
import { attachmentUrl, type EnquiryAttachment } from './api';

/** Starts the browser download of a signed link (kept apart so tests can replace it). */
export function startDownload(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** The customer email / RFQ files of an enquiry. Each download asks the server for a permission-checked, short-lived link. */
export function AttachmentsTab({
  enquiryId,
  items,
}: {
  enquiryId: string;
  items: EnquiryAttachment[];
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);

  const download = async (a: EnquiryAttachment) => {
    if (busy) return;
    setBusy(a.id);
    try {
      startDownload(await attachmentUrl(enquiryId, a.id));
    } catch (e) {
      notify.error(errorMessage(toAppError(e)));
    } finally {
      setBusy(null);
    }
  };

  if (!items.length) return <Empty description={t('enq.attach.none')} />;
  return (
    <List
      bordered
      aria-label={t('enq.attach.title')}
      dataSource={items}
      renderItem={(a) => (
        <List.Item
          key={a.id}
          actions={[
            <Button
              key="dl"
              icon={<DownloadOutlined />}
              loading={busy === a.id}
              disabled={!!busy && busy !== a.id}
              aria-label={t('enq.attach.download_named', { name: a.fileName })}
              onClick={() => void download(a)}
            >
              {t('enq.attach.download')}
            </Button>,
          ]}
        >
          <PaperClipOutlined /> <Typography.Text>{a.fileName}</Typography.Text>{' '}
          <Typography.Text type="secondary">{formatBytes(a.sizeBytes)}</Typography.Text>
        </List.Item>
      )}
    />
  );
}
