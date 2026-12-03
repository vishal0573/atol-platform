import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Flex, Input, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Entry to the per-user access screen (roles + devices). The API has no user search yet and the
 * employee payload carries no `userId`, so the user id is entered here (reported as an API gap).
 */
export default function UserAccessLookupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    const v = value.trim();
    if (!v) return setError(t('val.required'));
    if (!UUID.test(v)) return setError(t('access.user.invalid_id'));
    navigate(`/admin/user-access/${v}`);
  };
  return (
    <PageContainer title={t('access.user.lookup_title')}>
      <Card style={{ maxWidth: 640 }}>
        <Flex vertical gap={12}>
          <Alert type="info" showIcon message={t('access.user.lookup_note')} />
          <label htmlFor="user-id">{t('access.user.id_label')}</label>
          <Input
            id="user-id"
            value={value}
            status={error ? 'error' : undefined}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onPressEnter={go}
            placeholder="00000000-0000-0000-0000-000000000000"
            autoComplete="off"
          />
          {error && (
            <Typography.Text type="danger" role="alert">
              {error}
            </Typography.Text>
          )}
          <div>
            <Button type="primary" onClick={go}>
              {t('access.user.open')}
            </Button>
          </div>
        </Flex>
      </Card>
    </PageContainer>
  );
}
