import { CheckCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Flex, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { PageSkeleton } from '@/components/PageSkeleton';
import { statusColours } from '@/theme';
import { useFieldGroups, useRoles, type RoleSummary } from './api';
import { fieldGroupLabel } from './labels';

/** Confidential field-group matrix (ATOL-210, M12): which role sees which field group. Read-only. */
export default function FieldMatrixPage() {
  const { t } = useTranslation();
  const roles = useRoles({ pageSize: 100 });
  const groups = useFieldGroups();
  const rows = roles.data?.data ?? [];
  const loading = roles.isPending || groups.isPending;
  const failed = roles.isError || groups.isError;

  let body;
  if (loading) body = <PageSkeleton variant="list" />;
  else if (failed)
    body = (
      <ErrorState
        error={roles.error ?? groups.error}
        onRetry={() => {
          void roles.refetch();
          void groups.refetch();
        }}
      />
    );
  else {
    const g = groups.data ?? [];
    const ok = statusColours.green;
    body = (
      <Table<RoleSummary>
        size="small"
        pagination={false}
        rowKey="id"
        dataSource={rows}
        scroll={{ x: 'max-content' }}
        aria-label={t('access.matrix.title')}
        columns={[
          {
            key: 'role',
            title: t('access.matrix.role'),
            fixed: 'left',
            render: (_: unknown, r) => <Link to={`/admin/roles/${r.id}`}>{r.name}</Link>,
          },
          ...g.map((fg) => ({
            key: fg.code,
            title: fieldGroupLabel(fg.code, fg.name),
            align: 'center' as const,
            render: (_: unknown, r: RoleSummary) =>
              r.fieldGroups.includes(fg.code) ? (
                <Flex gap={6} justify="center" align="center">
                  <CheckCircleFilled style={{ color: ok.solid }} aria-hidden />
                  <span>{t('access.matrix.yes')}</span>
                </Flex>
              ) : (
                <Flex gap={6} justify="center" align="center">
                  <MinusCircleOutlined aria-hidden />
                  <Typography.Text type="secondary">{t('access.matrix.no')}</Typography.Text>
                </Flex>
              ),
          })),
        ]}
      />
    );
  }

  return (
    <PageContainer title={t('access.matrix.title')}>
      <Flex vertical gap={12}>
        <Alert type="info" showIcon message={t('access.fields.note')} />
        <Card styles={{ body: { padding: 0 } }}>{body}</Card>
      </Flex>
    </PageContainer>
  );
}
