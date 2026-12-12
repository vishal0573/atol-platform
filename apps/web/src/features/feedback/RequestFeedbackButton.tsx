import { CopyOutlined, StarOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Modal } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { copyText } from '@/lib/blob';
import { formatDateTime } from '@/lib/dates';

interface FeedbackRequest {
  requestId: string;
  token: string;
  path: string;
  expiresAt: string;
}

/**
 * "Request client feedback" (M23, ATOL-615) for a COMPLETED placement: confirms, creates the one-time
 * rating link and shows it with copy and WhatsApp share. A new link voids the older one. The token is
 * returned once, so it is only held in this dialog.
 */
export function RequestFeedbackButton({
  placementId,
  placementNumber,
  status,
}: {
  placementId: string;
  placementNumber: string;
  status: string;
}) {
  const { t } = useTranslation();
  const can = usePermission('placements.confirm');
  const [confirming, setConfirming] = useState(false);
  const [link, setLink] = useState<(FeedbackRequest & { url: string }) | null>(null);
  const create = useIdempotentMutation<void, FeedbackRequest>({
    mutationFn: async (_v, config) =>
      (await api.post<FeedbackRequest>(`/placements/${placementId}/feedback-request`, {}, config))
        .data,
    onSuccess: (r) => {
      setConfirming(false);
      setLink({ ...r, url: `${window.location.origin}${r.path}` });
    },
  });
  if (!can || status !== 'COMPLETED') return null;
  const message = t('fbreq.message', { number: placementNumber, url: link?.url ?? '' });
  return (
    <>
      <Button icon={<StarOutlined />} onClick={() => setConfirming(true)}>
        {t('fbreq.action')}
      </Button>
      <Modal
        open={confirming}
        title={t('fbreq.confirm_title')}
        okText={create.isError ? t('fbreq.retry') : t('fbreq.confirm_ok')}
        cancelText={t('common.button.cancel')}
        confirmLoading={create.isPending}
        onOk={() => create.mutate()}
        onCancel={() => {
          create.reset();
          setConfirming(false);
        }}
        maskClosable={!create.isPending}
        destroyOnHidden
      >
        <Flex vertical gap={12}>
          <span>{t('fbreq.confirm_body')}</span>
          {create.isError && (
            <Alert
              type="error"
              showIcon
              message={t('fbreq.failed')}
              description={errorMessage(toAppError(create.error))}
            />
          )}
        </Flex>
      </Modal>
      <Modal
        open={!!link}
        onCancel={() => setLink(null)}
        footer={null}
        title={t('fbreq.title')}
        destroyOnHidden
      >
        {link && (
          <Flex vertical gap={12}>
            <Alert
              type="info"
              showIcon
              message={t('fbreq.ready', { when: formatDateTime(link.expiresAt) })}
            />
            <Input.TextArea
              readOnly
              autoSize
              value={link.url}
              aria-label={t('fbreq.link')}
              onFocus={(e) => e.target.select()}
            />
            <Flex gap={8} wrap>
              <Button
                type="primary"
                icon={<CopyOutlined />}
                onClick={async () =>
                  (await copyText(link.url))
                    ? notify.success(t('fbreq.copied'))
                    : notify.error(t('fbreq.copy_failed'))
                }
              >
                {t('fbreq.copy')}
              </Button>
              <Button
                icon={<WhatsAppOutlined />}
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('fbreq.whatsapp')}
              </Button>
            </Flex>
          </Flex>
        )}
      </Modal>
    </>
  );
}
