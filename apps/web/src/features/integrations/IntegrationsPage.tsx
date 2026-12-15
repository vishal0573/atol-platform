import {
  ApiOutlined,
  CheckCircleFilled,
  EditOutlined,
  ExclamationCircleFilled,
  EyeOutlined,
  PoweroffOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Input, Modal, Space, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { QueryState } from '@/components/QueryState';
import { RevealSecretModal } from '@/components/SecretReveal';
import {
  revealIntegrationField,
  testIntegration,
  useIntegrations,
  type IntegrationField,
  type IntegrationStatus,
  type TestResult,
} from './api';
import { IntegrationForm, fieldLabel } from './IntegrationForm';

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

function SourceTag({ f }: { f: IntegrationField }) {
  const { t } = useTranslation();
  if (!f.set) return <Tag>{t('integrations.not_set')}</Tag>;
  return f.source === 'admin' ? (
    <Tag color="blue">{t('integrations.source.admin')}</Tag>
  ) : (
    <Tag color="default">{t('integrations.source.server')}</Tag>
  );
}

/** Test dialog: SMS and system email ask where to send one test message; the others test straight away. */
function TestModal({ i, onClose }: { i: IntegrationStatus; onClose: () => void }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(
        await testIntegration(
          i.key,
          i.testNeeds === 'mobile'
            ? { mobile: target }
            : i.testNeeds === 'email' && target
              ? { email: target }
              : {},
        ),
      );
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t('integrations.test_title', {
        name: t(`integrations.name.${i.key}`, { defaultValue: i.key }),
      })}
      onCancel={onClose}
      footer={
        <Space>
          <Button onClick={onClose}>{t('integrations.close')}</Button>
          <Button
            type="primary"
            loading={busy}
            disabled={i.testNeeds === 'mobile' && !target}
            onClick={() => void run()}
          >
            {t('integrations.run_test')}
          </Button>
        </Space>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Paragraph type="secondary">
          {t(`integrations.test_hint.${i.testNeeds ?? 'none'}`)}
        </Typography.Paragraph>
        {i.testNeeds && (
          <Input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            inputMode={i.testNeeds === 'mobile' ? 'tel' : 'email'}
            aria-label={t(`integrations.test_target.${i.testNeeds}`)}
            placeholder={t(`integrations.test_target.${i.testNeeds}`)}
            maxLength={i.testNeeds === 'mobile' ? 15 : 200}
          />
        )}
        {error && <Alert type="error" showIcon role="alert" message={error} />}
        {result && (
          <Alert
            role="status"
            type={result.ok ? 'success' : 'warning'}
            showIcon
            message={t(`integrations.test.${result.code}`, {
              defaultValue: result.ok ? t('integrations.test.ok') : t('integrations.test.error'),
            })}
            description={result.detail}
          />
        )}
      </Space>
    </Modal>
  );
}

/**
 * Administration > Integrations (D-114): status, edit, test and show saved secrets. Values saved here are encrypted
 * and win over the server settings file; saving and showing a secret need the signed-in user's password.
 */
export default function IntegrationsPage() {
  const { t } = useTranslation();
  const q = useIntegrations();
  const [editing, setEditing] = useState<string | null>(null);
  const [testing, setTesting] = useState<IntegrationStatus | null>(null);
  const [reveal, setReveal] = useState<{ key: string; field: IntegrationField } | null>(null);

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
                title={
                  <Space wrap>
                    <span>{t(`integrations.name.${i.key}`, { defaultValue: i.key })}</span>
                    <IntegrationTag i={i} />
                  </Space>
                }
                extra={
                  <Space wrap>
                    <Button
                      size="small"
                      icon={<ApiOutlined />}
                      onClick={() => setTesting(i)}
                      aria-label={t('integrations.test_named', {
                        name: t(`integrations.name.${i.key}`, { defaultValue: i.key }),
                      })}
                    >
                      {t('integrations.test_button')}
                    </Button>
                    {i.fields.some((f) => f.editable) && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={() => setEditing(i.key)}
                        aria-label={t('integrations.edit_named', {
                          name: t(`integrations.name.${i.key}`, { defaultValue: i.key }),
                        })}
                      >
                        {t('integrations.edit')}
                      </Button>
                    )}
                  </Space>
                }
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
                      render: (v: string, f) => (
                        <Space direction="vertical" size={0}>
                          <Typography.Text>
                            {fieldLabel(t, v)}
                            {f.required && <Typography.Text type="danger"> *</Typography.Text>}
                          </Typography.Text>
                          <Typography.Text type="secondary" code style={{ fontSize: 11 }}>
                            {v}
                          </Typography.Text>
                          {!f.editable && (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {t('integrations.server_only')}
                            </Typography.Text>
                          )}
                        </Space>
                      ),
                    },
                    {
                      title: t('integrations.source.title'),
                      dataIndex: 'source',
                      render: (_: unknown, f) => <SourceTag f={f} />,
                    },
                    {
                      title: t('integrations.value'),
                      dataIndex: 'hint',
                      render: (h: string | null, f) =>
                        h ? (
                          <Space size={4}>
                            <Typography.Text
                              title={f.secret ? t('integrations.secret_hint') : undefined}
                            >
                              {h}
                            </Typography.Text>
                            {f.secret && (
                              <Button
                                size="small"
                                type="text"
                                icon={<EyeOutlined />}
                                onClick={() => setReveal({ key: i.key, field: f })}
                                aria-label={t('integrations.show_named', {
                                  name: fieldLabel(t, f.name),
                                })}
                              />
                            )}
                          </Space>
                        ) : (
                          t('common.dash')
                        ),
                    },
                  ]}
                />
                {editing === i.key && (
                  <IntegrationForm
                    integration={i}
                    open
                    onClose={() => setEditing(null)}
                    onReveal={(f) => setReveal({ key: i.key, field: f })}
                  />
                )}
              </Card>
            ))}
          </Space>
        )}
      </QueryState>
      {testing && <TestModal i={testing} onClose={() => setTesting(null)} />}
      <RevealSecretModal
        open={!!reveal}
        title={reveal ? fieldLabel(t, reveal.field.name) : ''}
        requirePassword
        reveal={(pw) => revealIntegrationField(reveal!.key, reveal!.field.name, pw ?? '')}
        onClose={() => setReveal(null)}
      />
    </PageContainer>
  );
}
