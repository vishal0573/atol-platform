import { CheckCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Flex, Table, Typography } from 'antd';
import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { api } from '@/api/axios';
import { ErrorState } from '@/components/ErrorState';
import { PageSkeleton } from '@/components/PageSkeleton';
import { statusColours } from '@/theme';
import { accessKeys, useFieldGroups, useRoles, type RoleDetail } from './api';
import { fieldGroupLabel } from './labels';

/** Confidential field-group matrix (ATOL-210, M12): which role sees which field group. Read-only. */
export default function FieldMatrixPage() {
  const { t } = useTranslation();
  const roles = useRoles({ pageSize: 100 });
  const groups = useFieldGroups();
  const details = useQueries({
    queries: (roles.data?.data ?? []).map((r) => ({
      queryKey: accessKeys.role(r.id),
      queryFn: async () => (await api.get<RoleDetail>(`/roles/${r.id}`)).data,
    })),
  });

  const rows = useMemo(
    () => details.map((d) => d.data).filter((d): d is RoleDetail => !!d),
    [details],
  );
  const loading = roles.isPending || groups.isPending || details.some((d) => d.isPending);
  const failed = roles.isError || groups.isError || details.some((d) => d.isError);

  let body;
  if (loading) body = <PageSkeleton variant="list" />;
  else if (failed)
    body = (
      <ErrorState
        error={roles.error ?? groups.error ?? details.find((d) => d.isError)?.error}
        onRetry={() => {
          void roles.refetch();
          void groups.refetch();
          details.filter((d) => d.isError).forEach((d) => void d.refetch());
        }}
      />
    );
  else {
    const g = groups.data ?? [];
    const ok = statusColours.green;
    body = (
      <Table<RoleDetail>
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
            render: (_: unknown, r: RoleDetail) =>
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
