import { CheckCircleFilled, ExclamationCircleFilled, PoweroffOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Space, Table, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { useIntegrations, type IntegrationField, type IntegrationStatus } from './api';

export function IntegrationTag({ i }: { i: IntegrationStatus }) {
  const { t } = useTranslation();
  if (!i.enabled) return <Tag icon={<PoweroffOutlined />}>{t('integrations.off')}</Tag>;
  if (i.configured)
    return (
      <Tag icon={<CheckCircleFilled />} color="success">
        {t('integrations.configured')}
      </Tag>
    );
  return (
    <Tag icon={<ExclamationCircleFilled />} color="warning">
      {t('integrations.not_configured')}
    </Tag>
  );
}

/** Administration > Integrations: read-only status. Secrets show their last 4 characters only; there is no reveal by design (D-113). */
export default function IntegrationsPage() {
  const { t } = useTranslation();
  const q = useIntegrations();
  return (
    <PageContainer title={t('integrations.title')}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('integrations.note')}
        description={t('integrations.intro')}
      />
      <QueryState query={q}>
        {(items) => (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {items.map((i) => (
              <Card
                key={i.key}
                size="small"
                title={t(`integrations.name.${i.key}`, { defaultValue: i.key })}
                extra={<IntegrationTag i={i} />}
              >
                <Table<IntegrationField>
                  size="small"
                  pagination={false}
                  rowKey="name"
                  dataSource={i.fields}
                  scroll={{ x: true }}
                  columns={[
                    {
                      title: t('integrations.field'),
                      dataIndex: 'name',
                      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
                    },
                    {
                      title: '',
                      dataIndex: 'set',
                      render: (set: boolean) => (
                        <Tag color={set ? 'success' : undefined}>
                          {set ? t('integrations.set') : t('integrations.not_set')}
                        </Tag>
                      ),
                    },
                    {
                      title: t('integrations.value'),
                      dataIndex: 'hint',
                      render: (h: string | null, f) =>
                        h ? (
                          <Typography.Text
                            title={f.secret ? t('integrations.secret_hint') : undefined}
                          >
                            {h}
                          </Typography.Text>
                        ) : (
                          t('common.dash')
                        ),
                    },
                  ]}
                />
              </Card>
            ))}
          </Space>
        )}
      </QueryState>
    </PageContainer>
  );
}
