import { WarningOutlined } from '@ant-design/icons';
import type { QueryClient } from '@tanstack/react-query';
import { Button, Space } from 'antd';
import type { NotificationInstance } from 'antd/es/notification/interface';
import type { TFunction } from 'i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { statusColours } from '@/theme';
import { notifKeys, internalPath, type NotificationItem } from './api';

/**
 * M21 US-M21-12 #1: a critical alert stays on screen until it is acknowledged (AntD `duration: 0`).
 * "Acknowledge" posts the notification ack when one is required, else marks it read; the pop-up only
 * closes when the server accepted it, so a failed acknowledge stays visible with an error.
 */
export function showPersistentAlert(
  notification: NotificationInstance,
  n: NotificationItem,
  text: { title: string; body: string },
  t: TFunction,
  qc: QueryClient,
  navigate?: (path: string) => void,
): void {
  const key = `critical-${n.id}`;
  const path = internalPath(n.deepLink);
  const acknowledge = async () => {
    try {
      await api.post(`/me/notifications/${n.id}/${n.requiresAck ? 'ack' : 'read'}`, {});
      notification.destroy(key);
      void qc.invalidateQueries({ queryKey: notifKeys.all });
    } catch {
      notify.error(t('notifications.persistent.ack_failed'));
    }
  };
  notification.open({
    key,
    duration: 0,
    icon: <WarningOutlined style={{ color: statusColours.red.solid }} />,
    message: text.title,
    description: text.body,
    role: 'alert',
    btn: (
      <Space>
        {path && navigate && (
          <Button
            size="small"
            onClick={() => {
              navigate(path);
            }}
          >
            {t('notifications.persistent.open')}
          </Button>
        )}
        <Button type="primary" size="small" onClick={() => void acknowledge()}>
          {t('notifications.persistent.acknowledge')}
        </Button>
      </Space>
    ),
  });
}
