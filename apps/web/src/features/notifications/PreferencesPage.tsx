import { LockOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Flex, List, Space, Switch, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { notifKeys, usePreferences, type PrefRow } from './api';
import {
  browserAlertsEnabled,
  browserAlertsSupported,
  disableBrowserAlerts,
  enableBrowserAlerts,
  isElectron,
} from './desktop';

/** Only the in-app channel is editable here; critical events cannot be muted (server enforced too). */
function DesktopAlerts() {
  const { t } = useTranslation();
  const [on, setOn] = useState(browserAlertsEnabled());
  const [denied, setDenied] = useState(false);
  if (isElectron())
    return <Alert type="info" showIcon message={t('notifications.desktop.electron')} />;
  if (!browserAlertsSupported())
    return <Alert type="info" showIcon message={t('notifications.desktop.unsupported')} />;
  return (
    <Card size="small" title={t('notifications.desktop.title')}>
      <Flex justify="space-between" align="center" gap={12} wrap>
        <Typography.Text style={{ flex: 1, minWidth: 200 }}>
          {t('notifications.desktop.help')}
        </Typography.Text>
        <Switch
          checked={on}
          checkedChildren={t('notifications.on')}
          unCheckedChildren={t('notifications.off')}
          aria-label={t('notifications.desktop.title')}
          onChange={async (v) => {
            if (!v) {
              disableBrowserAlerts();
              setOn(false);
              return;
            }
            const p = await enableBrowserAlerts();
            setOn(p === 'granted');
            setDenied(p !== 'granted');
          }}
        />
      </Flex>
      {denied && (
        <Alert
          style={{ marginTop: 8 }}
          type="warning"
          showIcon
          message={t('notifications.desktop.denied')}
        />
      )}
    </Card>
  );
}

export default function PreferencesPage() {
  const { t } = useTranslation();
  const query = usePreferences();
  const save = useIdempotentMutation<{ type: string; muted: boolean }, unknown>({
    mutationFn: async (v, config) =>
      (
        await api.put(
          '/me/notification-preferences',
          { items: [{ eventType: v.type, channel: 'INAPP', muted: v.muted }] },
          config,
        )
      ).data,
    invalidate: [notifKeys.prefs as unknown as string[]],
    onSuccess: () => notify.success(t('notifications.prefs.saved')),
  });
  return (
    <PageContainer title={t('notifications.prefs.title')}>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <DesktopAlerts />
        <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
          {t('notifications.prefs.help')}
        </Typography.Paragraph>
        <QueryState query={query} skeleton={{ variant: 'list' }}>
          {(rows: PrefRow[]) => (
            <Card styles={{ body: { padding: 0 } }}>
              <List
                aria-label={t('notifications.prefs.title')}
                dataSource={rows}
                renderItem={(r) => (
                  <List.Item
                    style={{ padding: '12px 16px' }}
                    actions={[
                      r.mutable ? (
                        <Switch
                          key="s"
                          checked={!r.muted['INAPP']}
                          loading={save.isPending && save.variables?.type === r.type}
                          disabled={save.isPending}
                          checkedChildren={t('notifications.on')}
                          unCheckedChildren={t('notifications.off')}
                          aria-label={t(`notifications.type.${r.type}`, { defaultValue: r.type })}
                          onChange={(on) => save.mutate({ type: r.type, muted: !on })}
                        />
                      ) : (
                        <Typography.Text key="l" type="secondary">
                          <LockOutlined /> {t('notifications.prefs.always')}
                        </Typography.Text>
                      ),
                    ]}
                  >
                    {t(`notifications.type.${r.type}`, { defaultValue: r.type })}
                  </List.Item>
                )}
              />
            </Card>
          )}
        </QueryState>
        <Typography.Text type="secondary">{t('notifications.prefs.channels')}</Typography.Text>
      </Space>
    </PageContainer>
  );
}
