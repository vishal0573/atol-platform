import { NotificationOutlined } from '@ant-design/icons';
import { Alert, Badge, Button } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useMarkRead } from './AnnouncementDrawer';
import { useUnread } from './api';

/** Header megaphone with the unread count; opens the announcement inbox (everyone can read announcements). */
export function AnnouncementsBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const status = useAuthStore((s) => s.status);
  const unread = useUnread(status === 'authenticated');
  const count = unread.data?.meta.unreadCount ?? 0;
  return (
    <Badge count={count} size="small" overflowCount={99}>
      <Button
        type="text"
        icon={<NotificationOutlined />}
        aria-label={t('announcements.bell_aria', { count })}
        onClick={() => navigate('/announcements')}
      />
    </Badge>
  );
}

/** Banner for the newest unread announcement; "Read" writes the receipt, the close button only hides it for now. */
export function AnnouncementBanner() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const unread = useUnread(status === 'authenticated');
  const markRead = useMarkRead();
  const [hidden, setHidden] = useState<string | null>(null);
  const first = unread.data?.data[0];
  if (!first || hidden === first.id) return null;
  const more = (unread.data?.meta.unreadCount ?? 1) - 1;
  return (
    <Alert
      type={first.requireRead ? 'warning' : 'info'}
      showIcon
      icon={<NotificationOutlined />}
      style={{ marginBottom: 16 }}
      closable={!first.requireRead}
      onClose={() => setHidden(first.id)}
      message={first.title}
      description={
        <>
          <span style={{ overflowWrap: 'anywhere' }}>
            {first.body.length > 160 ? `${first.body.slice(0, 160)}...` : first.body}
          </span>
          {more > 0 && <div>{t('announcements.banner_more', { count: more })}</div>}
        </>
      }
      action={
        <>
          <Link to={`/announcements/${first.id}`}>
            <Button size="small" type="primary">
              {t('announcements.banner_open')}
            </Button>
          </Link>
          <Button
            size="small"
            style={{ marginInlineStart: 8 }}
            loading={markRead.isPending}
            onClick={() => markRead.mutate(first.id)}
          >
            {t('announcements.banner_read')}
          </Button>
        </>
      }
    />
  );
}
