import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Button, Card, Col, Row, Select, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { api } from '@/api/axios';
import { QueryState } from '@/components/QueryState';
import { MasterTable, Toolbar, useListParams, type MasterColumn } from '../masters/shared';
import { IMPORT_STATUSES, fetchImportTypes, type ImportHistoryItem, type ImportType } from './api';
import { DownloadButton } from './ImportWizard';
import { ImportStatusChip, formatWhen } from './shared';

function TypeCard({ it }: { it: ImportType }) {
  const { t } = useTranslation();
  return (
    <Card
      size="small"
      title={
        <Space>
          <Tag>{it.loadOrder}</Tag>
          {t(`imports.type.${it.type}`)}
        </Space>
      }
      style={{ height: '100%' }}
    >
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        {it.ready ? (
          <Typography.Text type="success">
            <CheckCircleOutlined /> {t('imports.centre.ready')}
          </Typography.Text>
        ) : (
          <Typography.Text type="warning">
            <WarningOutlined />{' '}
            {t('imports.load_first', {
              list: it.missingPrerequisites.map((m) => t(`imports.prereq.${m}`)).join(', '),
            })}
          </Typography.Text>
        )}
        <Typography.Text type="secondary">
          {it.lastCommitted?.committedAt
            ? t('imports.centre.last_run', {
                when: formatWhen(it.lastCommitted.committedAt),
                rows: formatIndianNumber(it.lastCommitted.validRows),
              })
            : t('imports.centre.never_run')}
        </Typography.Text>
        <Space wrap>
          <Link to={`/admin/imports/new/${it.type}`}>
            <Button type="primary">{t('imports.centre.start')}</Button>
          </Link>
          <DownloadButton
            url={`/imports/templates/${it.type}`}
            fallbackName={`atol-${it.type}-template.xlsx`}
          >
            {t('imports.template.download')}
          </DownloadButton>
        </Space>
      </Space>
    </Card>
  );
}

function History({ types }: { types: ImportType[] }) {
  const { t } = useTranslation();
  const list = useListParams(['type', 'status']);
  const query = useQuery({
    queryKey: ['imports', 'history', list.page, list.pageSize, list.values],
    queryFn: async () =>
      (
        await api.get<{ data: ImportHistoryItem[]; meta: { total: number } }>('/imports', {
          params: {
            page: list.page,
            pageSize: list.pageSize,
            type: list.values.type || undefined,
            status: list.values.status || undefined,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  const columns: MasterColumn<ImportHistoryItem>[] = [
    {
      key: 'file',
      title: t('imports.field.file'),
      priority: 1,
      render: (r) => <Typography.Text strong>{r.fileName}</Typography.Text>,
    },
    {
      key: 'type',
      title: t('imports.field.type'),
      priority: 1,
      render: (r) => t(`imports.type.${r.type}`, { defaultValue: r.type }),
    },
    {
      key: 'status',
      title: t('imports.field.status'),
      priority: 1,
      render: (r) => <ImportStatusChip status={r.status} />,
    },
    {
      key: 'rows',
      title: t('imports.field.rows'),
      priority: 2,
      render: (r) =>
        t('imports.history.rows', {
          total: formatIndianNumber(r.totalRows),
          errors: formatIndianNumber(r.errorRows),
        }),
    },
    {
      key: 'when',
      title: t('imports.field.uploaded'),
      priority: 2,
      render: (r) => formatWhen(r.committedAt ?? r.createdAt),
    },
  ];
  const actions = (r: ImportHistoryItem) => (
    <Space wrap>
      <Link to={`/admin/imports/${r.id}`}>
        <Button size="small">{t('imports.history.open')}</Button>
      </Link>
      {r.errorFileId && (
        <DownloadButton
          size="small"
          url={`/imports/${r.id}/error-file`}
          fallbackName={`errors-${r.type}.xlsx`}
        >
          {t('imports.errors.download_short')}
        </DownloadButton>
      )}
    </Space>
  );

  return (
    <Card title={t('imports.history.title')} size="small">
      <Toolbar>
        <Select
          allowClear
          value={list.values.type || undefined}
          onChange={(v) => list.set({ type: v })}
          placeholder={t('imports.field.type')}
          aria-label={t('imports.field.type')}
          options={types.map((x) => ({ value: x.type, label: t(`imports.type.${x.type}`) }))}
          style={{ width: 200 }}
        />
        <Select
          allowClear
          value={list.values.status || undefined}
          onChange={(v) => list.set({ status: v })}
          placeholder={t('imports.field.status')}
          aria-label={t('imports.field.status')}
          options={IMPORT_STATUSES.map((s) => ({
            value: s,
            label: t(`status.import_sync_job.${s.toLowerCase()}`),
          }))}
          style={{ width: 200 }}
        />
      </Toolbar>
      <QueryState
        query={query}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: list.filtered,
          onClearFilters: list.clear,
          title: list.filtered ? undefined : t('imports.history.empty'),
        }}
      >
        {(d) => (
          <MasterTable
            rows={d.data}
            total={d.meta.total}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            loading={query.isFetching}
            columns={columns}
            actionsTitle={t('masters.field.actions')}
            actions={actions}
            renderCard={(r) => (
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Typography.Text strong>{r.fileName}</Typography.Text>
                <Space wrap>
                  <ImportStatusChip status={r.status} />
                  <Typography.Text type="secondary">
                    {t(`imports.type.${r.type}`, { defaultValue: r.type })}
                  </Typography.Text>
                </Space>
                <Typography.Text type="secondary">
                  {formatWhen(r.committedAt ?? r.createdAt)}
                </Typography.Text>
              </Space>
            )}
          />
        )}
      </QueryState>
    </Card>
  );
}

/** W-MST-07: import centre (types in load order, templates) plus the run history. */
export default function ImportsPage() {
  const { t } = useTranslation();
  const types = useQuery({ queryKey: ['imports', 'types'], queryFn: fetchImportTypes });
  return (
    <PageContainer title={t('imports.title')}>
      <Space direction="vertical" size={24} style={{ width: '100%' }}>
        <QueryState
          query={types}
          skeleton={{ variant: 'list' }}
          empty={{ title: t('imports.centre.none') }}
        >
          {(list) => (
            <>
              <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                {t('imports.centre.order_hint')}
              </Typography.Paragraph>
              <Row gutter={[16, 16]}>
                {list.map((it) => (
                  <Col key={it.type} xs={24} md={12} xl={8}>
                    <TypeCard it={it} />
                  </Col>
                ))}
              </Row>
              <History types={list} />
            </>
          )}
        </QueryState>
      </Space>
    </PageContainer>
  );
}
