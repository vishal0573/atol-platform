import {
  CheckOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Button, Flex, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { useNavigate } from 'react-router-dom';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import { internalPath, notifKeys, type NotificationItem } from './api';
import { notificationText } from './text';

const SEVERITY = {
  INFO: { colour: 'blue', icon: <InfoCircleOutlined />, label: 'notifications.sev.INFO' },
  WARN: { colour: 'amber', icon: <WarningOutlined />, label: 'notifications.sev.WARN' },
  CRITICAL: {
    colour: 'red',
    icon: <ExclamationCircleOutlined />,
    label: 'notifications.sev.CRITICAL',
  },
} as const;

/** One notification: severity icon + word, text, time, unread marker, optional acknowledge. Click opens its target. */
export function NotificationItemView({
  n,
  onOpened,
}: {
  n: NotificationItem;
  onOpened?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sev = SEVERITY[n.severity];
  const c = statusColours[sev.colour];
  const { title, body } = notificationText(n, t);
  const unread = !n.readAt;
  const read = useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) =>
      (await api.post(`/me/notifications/${n.id}/read`, {}, config)).data,
    invalidate: [notifKeys.all as unknown as string[]],
  });
  const ack = useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) =>
      (await api.post(`/me/notifications/${n.id}/ack`, {}, config)).data,
    invalidate: [notifKeys.all as unknown as string[]],
  });
  const target = internalPath(n.deepLink);

  const open = () => {
    if (unread) read.mutate();
    if (target) {
      onOpened?.();
      navigate(target);
    }
  };

  return (
    <div
      data-testid="notification-item"
      data-unread={unread}
      style={{
        padding: '10px 12px',
        borderInlineStart: `4px solid ${c.solid}`,
        background: unread ? c.tint : undefined,
      }}
    >
      <Flex gap={8} align="start">
        <span style={{ color: c.solid, paddingTop: 2 }} aria-hidden>
          {sev.icon}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <button
            type="button"
            onClick={open}
            style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}
          >
            <Typography.Text strong={unread} style={{ display: 'block', overflowWrap: 'anywhere' }}>
              {title}
            </Typography.Text>
            {body && (
              <Typography.Text
                type="secondary"
                style={{ display: 'block', overflowWrap: 'anywhere' }}
              >
                {body}
              </Typography.Text>
            )}
          </button>
          <Space size={8} wrap style={{ marginTop: 2 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t(sev.label)} · {formatDateTime(n.createdAt)}
            </Typography.Text>
            {unread && (
              <Typography.Text style={{ fontSize: 12, color: c.text }}>
                {t('notifications.unread')}
              </Typography.Text>
            )}
            {n.requiresAck && !n.acknowledgedAt && (
              <Button
                size="small"
                icon={<CheckOutlined />}
                loading={ack.isPending}
                onClick={() => ack.mutate()}
              >
                {t('notifications.ack')}
              </Button>
            )}
            {n.requiresAck && n.acknowledgedAt && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                <CheckOutlined /> {t('notifications.acked')}
              </Typography.Text>
            )}
          </Space>
        </div>
      </Flex>
    </div>
  );
}
