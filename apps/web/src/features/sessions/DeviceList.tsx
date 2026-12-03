import { DesktopOutlined, MobileOutlined } from '@ant-design/icons';
import { Button, Flex, Popconfirm, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import type { QueryLike } from '@/components/QueryState';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import type { Device } from '@/features/access/api';

export interface DeviceListProps {
  query: QueryLike<{ data: Device[] }>;
  /** Hide the sign-out action (no permission). */
  canRevoke: boolean;
  onRevoke: (device: Device) => Promise<unknown>;
  revokingId?: string | null;
  ariaLabel: string;
}

const platformKey = (p: string) => `sessions.platform.${p.toLowerCase()}`;

/** Devices register shared by "My devices" and the admin user screen (ATOL-209 / ATOL-211). */
export function DeviceList({ query, canRevoke, onRevoke, revokingId, ariaLabel }: DeviceListProps) {
  const { t } = useTranslation();
  const green = statusColours.green;

  const label = (d: Device) => {
    const platform = t(platformKey(d.platform), { defaultValue: d.platform });
    return d.name ? `${d.name} (${platform})` : `${platform} - ${d.appFlavor}`;
  };

  const columns: AdminColumn<Device>[] = [
    {
      key: 'name',
      title: t('sessions.devices.device'),
      card: 'title',
      render: (d) => (
        <Flex gap={8} align="center" wrap component="span">
          {d.platform === 'WEB' || d.platform === 'WINDOWS' ? (
            <DesktopOutlined aria-hidden />
          ) : (
            <MobileOutlined aria-hidden />
          )}
          <span>{label(d)}</span>
        </Flex>
      ),
    },
    {
      key: 'version',
      title: t('sessions.devices.version'),
      priority: 2,
      render: (d) => d.appVersion ?? t('common.dash'),
    },
    {
      key: 'last',
      title: t('sessions.devices.last_seen'),
      render: (d) => formatDateTime(d.lastSeenAt),
    },
    {
      key: 'first',
      title: t('sessions.devices.first_seen'),
      priority: 3,
      render: (d) => formatDateTime(d.firstSeenAt),
    },
    {
      key: 'current',
      title: t('org.field.status'),
      card: 'badge',
      render: (d) =>
        d.current ? (
          <Tag
            style={{
              background: green.tint,
              borderColor: green.solid,
              color: green.text,
              marginInlineEnd: 0,
            }}
          >
            {t('sessions.devices.this_device')}
          </Tag>
        ) : null,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (d) =>
        canRevoke && !d.current ? (
          <Popconfirm
            title={t('sessions.devices.confirm_signout', { device: label(d) })}
            okText={t('sessions.devices.signout')}
            cancelText={t('common.button.cancel')}
            okButtonProps={{ danger: true }}
            onConfirm={() => onRevoke(d)}
          >
            <Button size="small" type="link" danger loading={revokingId === d.id}>
              {t('sessions.devices.signout')}
            </Button>
          </Popconfirm>
        ) : d.current ? (
          <Typography.Text type="secondary">{t('sessions.devices.current_hint')}</Typography.Text>
        ) : null,
    },
  ];

  return (
    <AdminTable
      ariaLabel={ariaLabel}
      query={query}
      columns={columns}
      rowKey={(d) => d.id}
      empty={{ title: t('sessions.devices.empty') }}
    />
  );
}
