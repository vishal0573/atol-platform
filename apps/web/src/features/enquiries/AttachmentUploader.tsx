import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  LoadingOutlined,
  PaperClipOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { Alert, Button, List, Popconfirm, Progress, Space, Typography, Upload } from 'antd';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { checkFile, formatBytes } from '@/lib/upload';
import {
  ATTACHMENT_EXT,
  ATTACHMENT_MAX_MB,
  removeEnquiryAttachment,
  uploadEnquiryAttachment,
} from './api';

/** One row of the uploader: a file already on the enquiry, or one picked in this session. */
export interface AttachItem {
  uid: string;
  /** Server file id once stored. */
  id?: string;
  name: string;
  size: number;
  status: 'uploading' | 'done' | 'error';
  progress?: number;
  error?: string;
  /** Already attached to the enquiry (edit of a draft) rather than uploaded in this session. */
  existing?: boolean;
}

interface Props {
  items: AttachItem[];
  onChange: (update: (prev: AttachItem[]) => AttachItem[]) => void;
  /** The posting rule needs a file (RFQ, CONTRACT): shows the hint while nothing is attached. */
  required: boolean;
  /** Draft being edited: removing an existing file calls the API. */
  enquiryId?: string;
  disabled?: boolean;
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * Customer email / RFQ picker (US-M03-03/04). Each file uploads at once and shows its own state with retry; the
 * ids of the stored files go in `attachmentFileIds` when the enquiry is saved.
 */
export function AttachmentUploader({ items, onChange, required, enquiryId, disabled }: Props) {
  const { t } = useTranslation();
  const files = useRef(new Map<string, File>());

  const patch = (key: string, p: Partial<AttachItem>) =>
    onChange((prev) => prev.map((i) => (i.uid === key ? { ...i, ...p } : i)));

  const send = async (key: string, file: File) => {
    patch(key, { status: 'uploading', progress: 0, error: undefined });
    try {
      const stored = await uploadEnquiryAttachment(file, (progress) => patch(key, { progress }));
      files.current.delete(key);
      patch(key, { status: 'done', id: stored.id, progress: 100 });
    } catch (e) {
      patch(key, { status: 'error', error: errorMessage(toAppError(e)) });
    }
  };

  const pick = (file: File): false => {
    const problem = checkFile(file, { exts: ATTACHMENT_EXT, maxMb: ATTACHMENT_MAX_MB });
    if (problem) {
      notify.error(
        t(`enq.attach.err_${problem}`, {
          types: 'PDF, Excel, Word, MSG, EML, JPG, PNG',
          max: ATTACHMENT_MAX_MB,
        }),
      );
      return false;
    }
    const key = uid();
    files.current.set(key, file);
    onChange((prev) => [
      ...prev,
      { uid: key, name: file.name, size: file.size, status: 'uploading' },
    ]);
    void send(key, file);
    return false;
  };

  const remove = async (item: AttachItem) => {
    if (item.existing && enquiryId && item.id) {
      try {
        await removeEnquiryAttachment(enquiryId, item.id);
      } catch (e) {
        notify.error(errorMessage(toAppError(e)));
        return;
      }
    }
    files.current.delete(item.uid);
    onChange((prev) => prev.filter((i) => i.uid !== item.uid));
  };

  const hasFile = items.some((i) => i.status !== 'error');

  return (
    <Space direction="vertical" style={{ width: '100%' }} data-testid="attachment-uploader">
      {required && !hasFile && (
        <Alert type="warning" showIcon role="status" message={t('enq.attach.required')} />
      )}
      <Upload
        multiple
        showUploadList={false}
        beforeUpload={(f) => pick(f as unknown as File)}
        accept={ATTACHMENT_EXT.join(',')}
        disabled={disabled}
      >
        <Button icon={<UploadOutlined />} disabled={disabled} size="large">
          {t('enq.attach.choose')}
        </Button>
      </Upload>
      <Typography.Text type="secondary">
        {t('enq.attach.help', { max: ATTACHMENT_MAX_MB })}
      </Typography.Text>
      {items.length > 0 && (
        <List
          size="small"
          bordered
          aria-label={t('enq.attach.title')}
          dataSource={items}
          renderItem={(i) => (
            <List.Item
              key={i.uid}
              actions={[
                i.status === 'error' && files.current.has(i.uid) ? (
                  <Button
                    key="retry"
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={() => void send(i.uid, files.current.get(i.uid) as File)}
                  >
                    {t('common.button.retry')}
                  </Button>
                ) : null,
                <Popconfirm
                  key="rm"
                  title={t('enq.attach.remove_confirm')}
                  okText={t('enq.attach.remove')}
                  cancelText={t('common.button.cancel')}
                  disabled={!i.existing}
                  onConfirm={() => void remove(i)}
                >
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={t('enq.attach.remove_named', { name: i.name })}
                    disabled={disabled}
                    onClick={i.existing ? undefined : () => void remove(i)}
                  />
                </Popconfirm>,
              ].filter(Boolean)}
            >
              <Space direction="vertical" size={0} style={{ width: '100%' }}>
                <Space wrap>
                  <PaperClipOutlined />
                  <Typography.Text>{i.name}</Typography.Text>
                  <Typography.Text type="secondary">{formatBytes(i.size)}</Typography.Text>
                  {i.status === 'uploading' && (
                    <Typography.Text type="secondary">
                      <LoadingOutlined /> {t('enq.attach.uploading')}
                    </Typography.Text>
                  )}
                  {i.status === 'done' && (
                    <Typography.Text type="success">
                      <CheckCircleOutlined /> {t('enq.attach.attached')}
                    </Typography.Text>
                  )}
                  {i.status === 'error' && (
                    <Typography.Text type="danger" role="alert">
                      <CloseCircleOutlined /> {t('enq.attach.not_uploaded')}
                      {i.error ? `: ${i.error}` : ''}
                    </Typography.Text>
                  )}
                </Space>
                {i.status === 'uploading' && (
                  <Progress percent={i.progress ?? 0} size="small" showInfo={false} />
                )}
              </Space>
            </List.Item>
          )}
        />
      )}
    </Space>
  );
}

/** True while any file is still going up: the form must wait before saving. */
export const isUploading = (items: AttachItem[]) => items.some((i) => i.status === 'uploading');

/** Ids of the files uploaded in this session (existing ones are already on the enquiry). */
export const newFileIds = (items: AttachItem[]): string[] =>
  items.filter((i) => i.status === 'done' && !i.existing && i.id).map((i) => i.id as string);
