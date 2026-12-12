import { CopyOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Modal, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { notify } from '@/app/notify';
import { copyText } from '@/lib/blob';
import { formatDateTime } from '@/lib/dates';

/** Shows one signed link right after it was requested (never kept in a list): copy, WhatsApp, expiry. */
export function ShareLinkModal({
  link,
  title,
  onClose,
}: {
  link: { url: string; expiresAt: string; expiresInSec: number } | null;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const copy = async () => {
    if (!link) return;
    const ok = await copyText(link.url);
    if (ok) notify.success(t('documents.share.copied'));
    else notify.error(t('documents.share.copy_failed'));
  };
  return (
    <Modal
      open={!!link}
      onCancel={onClose}
      footer={null}
      title={t('documents.share.title')}
      destroyOnHidden
    >
      {link && (
        <Flex vertical gap={12}>
          <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
            {title}
          </Typography.Text>
          <Input.TextArea
            readOnly
            autoSize
            value={link.url}
            aria-label={t('documents.share.link')}
            onFocus={(e) => e.target.select()}
          />
          <Alert
            type="warning"
            showIcon
            message={t('documents.share.expiry', {
              minutes: Math.max(1, Math.round(link.expiresInSec / 60)),
              when: formatDateTime(link.expiresAt),
            })}
            description={t('documents.share.warning')}
          />
          <Flex gap={8} wrap>
            <Button type="primary" icon={<CopyOutlined />} onClick={() => void copy()}>
              {t('documents.share.copy')}
            </Button>
            <Button
              icon={<WhatsAppOutlined />}
              href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${link.url}`)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('documents.share.whatsapp')}
            </Button>
          </Flex>
        </Flex>
      )}
    </Modal>
  );
}
