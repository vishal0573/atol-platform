import { SettingOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Segmented } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { useNotificationFeed, useUnreadCount } from './api';
import { useMarkAllRead } from './NotificationBell';
import { NotificationItemView } from './NotificationItemView';

/** Full notification list: all / unread, newest first, "load more" (cursor). */
export default function NotificationsPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const feed = useNotificationFeed({ unread: filter === 'unread', limit: 20 });
  const count = useUnreadCount();
  const markAll = useMarkAllRead();
  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <PageContainer
      title={t('notifications.title')}
      extra={[
        <Link key="p" to="/me/notifications/preferences">
          <Button icon={<SettingOutlined />}>{t('notifications.prefs.title')}</Button>
        </Link>,
        <Button
          key="m"
          disabled={(count.data ?? 0) === 0 || markAll.isPending}
          loading={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          {t('notifications.mark_all')}
        </Button>,
      ]}
    >
      <Segmented
        style={{ marginBottom: 16 }}
        value={filter}
        onChange={(v) => setFilter(v as 'all' | 'unread')}
        options={[
          { value: 'all', label: t('notifications.filter.all') },
          { value: 'unread', label: t('notifications.filter.unread', { count: count.data ?? 0 }) },
        ]}
        aria-label={t('notifications.title')}
      />
      <QueryState
        query={{ ...feed, data: feed.data ? items : undefined }}
        isEmpty={(d) => d.length === 0}
        empty={{
          title: filter === 'unread' ? t('notifications.empty_unread') : t('notifications.empty'),
        }}
      >
        {(rows) => (
          <Card styles={{ body: { padding: 0 } }}>
            {rows.map((n) => (
              <NotificationItemView key={n.id} n={n} />
            ))}
            {feed.hasNextPage && (
              <div style={{ padding: 12, textAlign: 'center' }}>
                <Button onClick={() => void feed.fetchNextPage()} loading={feed.isFetchingNextPage}>
                  {t('wa.list.more')}
                </Button>
              </div>
            )}
          </Card>
        )}
      </QueryState>
    </PageContainer>
  );
}
