import { BellOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Empty, Flex, Popover, Skeleton, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { useBp } from '@/hooks/useBp';
import { useDesktopBridge } from '@/lib/desktop';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { notifKeys, useNotificationFeed, useUnreadCount } from './api';
import { useNotificationLive } from './live';
import { NotificationItemView } from './NotificationItemView';

export function useMarkAllRead() {
  const { t } = useTranslation();
  return useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) =>
      (await api.post('/me/notifications/read-all', {}, config)).data,
    invalidate: [notifKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('notifications.all_read')),
  });
}

/** Header bell (W-SET-01): unread badge from REST + socket, dropdown with the latest items. */
export function NotificationBell() {
  const { t } = useTranslation();
  const bp = useBp();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { connected } = useNotificationLive();
  const count = useUnreadCount(connected ? false : 60_000);
  const feed = useNotificationFeed({ limit: 8 }, open);
  const markAll = useMarkAllRead();
  const unread = count.data ?? 0;
  useDesktopBridge(unread);
  const items = feed.data?.pages[0]?.data ?? [];
  const width = bp === 'xs' ? 'min(92vw, 360px)' : 380;

  const content = (
    <div style={{ width }} data-testid="notification-dropdown">
      <Flex justify="space-between" align="center" style={{ padding: '0 12px 8px' }}>
        <Typography.Text strong>{t('notifications.title')}</Typography.Text>
        <Button
          size="small"
          type="link"
          disabled={unread === 0 || markAll.isPending}
          loading={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          {t('notifications.mark_all')}
        </Button>
      </Flex>
      <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        {feed.isPending ? (
          <div style={{ padding: 12 }}>
            <Skeleton active paragraph={{ rows: 3 }} />
          </div>
        ) : feed.isError ? (
          <Flex vertical align="center" gap={8} style={{ padding: 16 }}>
            <Typography.Text>{t('state.error.generic')}</Typography.Text>
            <Button size="small" onClick={() => void feed.refetch()}>
              {t('state.error.retry')}
            </Button>
          </Flex>
        ) : items.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('notifications.empty')} />
        ) : (
          items.map((n) => (
            <NotificationItemView key={n.id} n={n} onOpened={() => setOpen(false)} />
          ))
        )}
      </div>
      <div style={{ padding: '8px 12px 0', textAlign: 'center' }}>
        <Link to="/notifications" onClick={() => setOpen(false)}>
          {t('notifications.view_all')}
        </Link>
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) void qc.invalidateQueries({ queryKey: ['notifications', 'feed'] });
      }}
      styles={{ body: { padding: '12px 0' } }}
    >
      <Badge count={unread} overflowCount={99} offset={[-4, 14]}>
        <Button
          type="text"
          icon={<BellOutlined style={{ fontSize: 18 }} />}
          aria-label={t('notifications.bell_aria', { count: unread })}
        />
      </Badge>
    </Popover>
  );
}
