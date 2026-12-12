import { CopyOutlined, LinkOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Modal } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { copyText } from '@/lib/blob';
import { formatDateTime } from '@/lib/dates';

export interface IssuedLink {
  url: string;
  token: string;
  expiresAt: string;
}

/**
 * "Send quote link": issues a one-time link for one vendor and one open requirement and shows it with copy and
 * WhatsApp share. The token is returned once by the API, so it is only held in this dialog.
 */
export function SendQuoteLinkButton({
  vendorId,
  vendorName,
  placementId,
  enquiryId,
  disabled,
}: {
  vendorId?: string;
  vendorName?: string;
  placementId?: string;
  enquiryId?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const can = usePermission('quotes.assist');
  const [link, setLink] = useState<IssuedLink | null>(null);
  const issue = useIdempotentMutation<{ vendorId: string }, IssuedLink>({
    mutationFn: async (v, config) =>
      (
        await api.post<IssuedLink>(
          '/quote-links',
          { vendorId: v.vendorId, ...(placementId ? { placementId } : { enquiryId }) },
          config,
        )
      ).data,
    onSuccess: (l) => setLink(l),
  });
  if (!can) return null;
  const message = t('quotelink.message', { vendor: vendorName ?? '', url: link?.url ?? '' });
  return (
    <>
      <Button
        icon={<LinkOutlined />}
        disabled={disabled || !vendorId}
        loading={issue.isPending}
        onClick={() => vendorId && issue.mutate({ vendorId })}
      >
        {t('quotelink.send')}
      </Button>
      <Modal
        open={!!link}
        onCancel={() => setLink(null)}
        footer={null}
        title={t('quotelink.title')}
        destroyOnHidden
      >
        {link && (
          <Flex vertical gap={12}>
            <Alert
              type="info"
              showIcon
              message={t('quotelink.once', { when: formatDateTime(link.expiresAt) })}
            />
            <Input.TextArea
              readOnly
              autoSize
              value={link.url}
              aria-label={t('quotelink.link')}
              onFocus={(e) => e.target.select()}
            />
            <Flex gap={8} wrap>
              <Button
                type="primary"
                icon={<CopyOutlined />}
                onClick={async () =>
                  (await copyText(link.url))
                    ? notify.success(t('quotelink.copied'))
                    : notify.error(t('quotelink.copy_failed'))
                }
              >
                {t('quotelink.copy')}
              </Button>
              <Button
                icon={<WhatsAppOutlined />}
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('quotelink.whatsapp')}
              </Button>
            </Flex>
          </Flex>
        )}
      </Modal>
    </>
  );
}
