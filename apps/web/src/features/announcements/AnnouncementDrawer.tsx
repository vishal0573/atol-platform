import { DownloadOutlined, EyeOutlined, PaperClipOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, App, Button, Descriptions, Drawer, Flex, Tag, Typography } from 'antd';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { downloadAuthed } from '@/lib/blob';
import { formatDateTime } from '@/lib/dates';
import { annKeys, useAnnouncement, type AnnouncementDetail } from './api';

/** Opening an announcement writes the read receipt once (idempotent on the server too). */
export function useMarkRead() {
  return useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) =>
      (await api.post(`/announcements/${id}/read`, {}, config)).data,
    invalidate: [annKeys.all as unknown as string[]],
    // an unreadable receipt must not block reading
  });
}

export function AnnouncementDrawer({
  id,
  onClose,
  onReceipts,
  canManage,
}: {
  id: string | undefined;
  onClose: () => void;
  onReceipts: (id: string, title: string) => void;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const { modal } = App.useApp();
  const q = useAnnouncement(id);
  const markRead = useMarkRead();
  const marked = useRef<string | null>(null);

  useEffect(() => {
    const d = q.data;
    if (!d || d.read || marked.current === d.id) return;
    marked.current = d.id;
    markRead.mutate(d.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const withdraw = useIdempotentMutation<string, unknown>({
    mutationFn: async (aid, config) =>
      (await api.post(`/announcements/${aid}/withdraw`, {}, config)).data,
    invalidate: [annKeys.all as unknown as string[]],
    onSuccess: () => {
      notify.success(t('announcements.withdrawn'));
      onClose();
    },
  });

  const confirmWithdraw = (aid: string) =>
    modal.confirm({
      title: t('announcements.withdraw_title'),
      content: t('announcements.withdraw_body'),
      okText: t('announcements.withdraw'),
      cancelText: t('common.button.cancel'),
      okButtonProps: { danger: true },
      onOk: () => withdraw.mutateAsync(aid),
    });

  const attach = async (d: AnnouncementDetail) => {
    try {
      await downloadAuthed(`/announcements/${d.id}/attachment`, 'attachment');
    } catch {
      notify.error(t('announcements.attachment_failed'));
    }
  };

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      width={bp === 'xs' ? '100%' : 560}
      title={t('announcements.detail')}
      destroyOnHidden
    >
      <QueryState query={q}>
        {(d) => (
          <Flex vertical gap={12}>
            <Typography.Title level={4} style={{ margin: 0, overflowWrap: 'anywhere' }}>
              {d.title}
            </Typography.Title>
            <Flex gap={8} wrap align="center">
              {d.publishedAt && (
                <Typography.Text type="secondary">{formatDateTime(d.publishedAt)}</Typography.Text>
              )}
              {d.requireRead && <Tag color="gold">{t('announcements.must_read')}</Tag>}
              {d.status !== 'PUBLISHED' && (
                <Tag>{t(`announcements.status.${d.status.toLowerCase()}`)}</Tag>
              )}
            </Flex>
            <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {d.body}
            </Typography.Paragraph>
            {d.hasAttachment && (
              <Button
                icon={<PaperClipOutlined />}
                onClick={() => void attach(d)}
                style={{ alignSelf: 'flex-start' }}
              >
                <DownloadOutlined /> {t('announcements.attachment')}
              </Button>
            )}
            {d.expiresAt && (
              <Typography.Text type="secondary">
                {t('announcements.expires', { when: formatDateTime(d.expiresAt) })}
              </Typography.Text>
            )}
            {canManage && d.manage && (
              <>
                <Descriptions
                  size="small"
                  column={1}
                  bordered
                  title={t('announcements.manage.title')}
                  items={[
                    {
                      key: 'st',
                      label: t('announcements.manage.status'),
                      children: t(`announcements.status.${d.manage.status.toLowerCase()}`),
                    },
                    {
                      key: 'rc',
                      label: t('announcements.manage.recipients'),
                      children: d.manage.recipientCount,
                    },
                    {
                      key: 'th',
                      label: t('announcements.compose.title_hi'),
                      children: d.manage.titleHi || t('announcements.manage.no_hindi'),
                    },
                    {
                      key: 'bh',
                      label: t('announcements.compose.body_hi'),
                      children: (
                        <span lang="hi" style={{ whiteSpace: 'pre-wrap' }}>
                          {d.manage.bodyHi || t('announcements.manage.no_hindi')}
                        </span>
                      ),
                    },
                  ]}
                />
                {!d.manage.titleHi || !d.manage.bodyHi ? (
                  <Alert type="info" showIcon message={t('announcements.manage.english_only')} />
                ) : null}
                <Flex gap={8} wrap>
                  <Button
                    icon={<EyeOutlined />}
                    onClick={() => onReceipts(d.id, d.title)}
                    disabled={d.manage.status === 'SCHEDULED'}
                  >
                    {t('announcements.reads.open')}
                  </Button>
                  {d.manage.status !== 'WITHDRAWN' && (
                    <Button
                      danger
                      icon={<StopOutlined />}
                      loading={withdraw.isPending}
                      onClick={() => confirmWithdraw(d.id)}
                    >
                      {t('announcements.withdraw')}
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </Flex>
        )}
      </QueryState>
    </Drawer>
  );
}
