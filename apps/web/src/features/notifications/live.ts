import { useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useLiveEvents } from '@/features/enquiries/live';
import { notifKeys, type NotificationItem } from './api';
import { showDesktopAlert } from './desktop';
import { showPersistentAlert } from './persistent';
import { notificationText } from './text';

/**
 * Keeps the bell in step: `notification.new` carries the new unread count, `notification.count`
 * follows reads on other devices. Both are hints; the count and feed are re-fetched from REST
 * after a reconnect. Also raises the desktop alert for a new item.
 */
export function useNotificationLive(): { connected: boolean } {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const { notification } = App.useApp();
  const navigate = useNavigate();
  const refetch = () => void qc.invalidateQueries({ queryKey: notifKeys.all });
  return useLiveEvents(
    {
      'notification.new': (p: NotificationItem & { unreadCount?: number }) => {
        if (typeof p.unreadCount === 'number') qc.setQueryData(notifKeys.count, p.unreadCount);
        else void qc.invalidateQueries({ queryKey: notifKeys.count });
        void qc.invalidateQueries({ queryKey: ['notifications', 'feed'] });
        const txt = notificationText(p, t);
        if (p.severity === 'CRITICAL') showPersistentAlert(notification, p, txt, t, qc, navigate);
        showDesktopAlert({
          ...txt,
          id: p.id,
          deepLink: p.deepLink,
          critical: p.severity === 'CRITICAL',
        });
      },
      'notification.count': (p: { unreadCount?: number }) => {
        if (typeof p.unreadCount === 'number') qc.setQueryData(notifKeys.count, p.unreadCount);
        void qc.invalidateQueries({ queryKey: ['notifications', 'feed'] });
      },
    },
    refetch,
  );
}
