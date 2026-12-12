import { WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Radio,
  Result,
  Space,
  Table,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { notify } from '@/app/notify';
import { EmptyState } from '@/components/EmptyState';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { approveImport, fetchImport, rejectImport, type ImportBatch } from './api';
import { ImportStatusChip, RowStatusTag, formatWhen, issueHint, issueMessage } from './shared';
import { Back, Counts, DownloadButton, WizardSteps, typeLabel } from './wizardParts';

export function BatchReview({ id }: { id: string }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const bp = useBp();
  const [onDuplicate, setOnDuplicate] = useState<'skip' | 'update'>('skip');

  const query = useQuery({
    queryKey: ['imports', 'batch', id],
    queryFn: () => fetchImport(id),
    refetchInterval: (q) =>
      q.state.data?.status === 'APPROVED' || q.state.data?.status === 'UPLOADED' ? 3000 : false,
  });
  const done = (b: ImportBatch) => {
    qc.setQueryData(['imports', 'batch', id], b);
    void qc.invalidateQueries({ queryKey: ['imports', 'history'] });
    void qc.invalidateQueries({ queryKey: ['imports', 'types'] });
    void qc.invalidateQueries({ queryKey: ['masters'] });
  };
  const approve = useMutation({
    mutationFn: () => approveImport(id, onDuplicate),
    onSuccess: (b) => {
      done(b);
      notify.success(t('imports.toast.committed'));
    },
    // the API re-validates at commit time; refresh so new errors show up
    onError: () => void query.refetch(),
  });
  const reject = useMutation({
    mutationFn: () => rejectImport(id),
    onSuccess: (b) => {
      done(b);
      notify.info(t('imports.toast.rejected'));
    },
    onError: () => void query.refetch(),
  });

  const b = query.data;
  const step = !b ? 2 : b.status === 'COMMITTED' || b.status === 'REJECTED' ? 3 : 2;

  return (
    <PageContainer
      title={b ? t('imports.wizard.title', { type: typeLabel(t, b.type) }) : t('imports.title')}
      breadcrumbRender={false}
      content={<Back />}
      extra={b ? [<ImportStatusChip key="s" status={b.status} />] : undefined}
    >
      <WizardSteps current={step} />
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(batch) => {
          const busy = approve.isPending || reject.isPending;
          const canDecide = batch.status === 'VALIDATED' || batch.status === 'FAILED';

          if (batch.status === 'COMMITTED') {
            const r = batch.result;
            return (
              <Result
                status="success"
                title={t('imports.done.committed_title')}
                subTitle={
                  r
                    ? t('imports.done.committed_body', {
                        created: formatIndianNumber(r.created),
                        updated: formatIndianNumber(r.updated),
                        skipped: formatIndianNumber(r.skipped),
                      })
                    : undefined
                }
                extra={[
                  <Link key="c" to="/admin/imports">
                    <Button type="primary">{t('imports.back_to_centre')}</Button>
                  </Link>,
                  <Link key="n" to={`/admin/imports/new/${batch.type}`}>
                    <Button>{t('imports.import_another')}</Button>
                  </Link>,
                ]}
              />
            );
          }
          if (batch.status === 'REJECTED') {
            return (
              <Result
                status="info"
                title={t('imports.done.rejected_title')}
                subTitle={t('imports.done.rejected_body')}
                extra={
                  <Link to={`/admin/imports/new/${batch.type}`}>
                    <Button type="primary">{t('imports.import_another')}</Button>
                  </Link>
                }
              />
            );
          }

          return (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }}>
                <Descriptions.Item label={t('imports.field.file')}>
                  {batch.fileName}
                </Descriptions.Item>
                <Descriptions.Item label={t('imports.field.uploaded')}>
                  {formatWhen(batch.createdAt)}
                </Descriptions.Item>
                <Descriptions.Item label={t('imports.field.status')}>
                  <ImportStatusChip status={batch.status} />
                </Descriptions.Item>
              </Descriptions>

              {batch.status === 'APPROVED' && (
                <Alert type="info" showIcon message={t('imports.alert.in_progress')} />
              )}
              {batch.status === 'FAILED' && (
                <Alert
                  type="error"
                  showIcon
                  message={t('imports.alert.failed')}
                  description={batch.failure ?? undefined}
                />
              )}
              {batch.sameFileCommittedBefore && (
                <Alert
                  type="warning"
                  showIcon
                  icon={<WarningOutlined />}
                  message={t('imports.alert.same_file', {
                    when: formatWhen(batch.sameFileCommittedBefore.committedAt) || t('common.dash'),
                  })}
                />
              )}
              {batch.prerequisitesSkipped && (
                <Alert
                  type="info"
                  showIcon
                  message={t('imports.alert.prereq_skipped', {
                    reason: batch.prerequisitesSkipped,
                  })}
                />
              )}

              <Counts b={batch} />

              {batch.errorRows > 0 ? (
                <Card
                  size="small"
                  title={t('imports.errors.title', { n: formatIndianNumber(batch.errorRows) })}
                  extra={
                    batch.errorFileId && (
                      <DownloadButton
                        url={`/imports/${batch.id}/error-file`}
                        fallbackName={`errors-${batch.type}.xlsx`}
                        size="small"
                      >
                        {t('imports.errors.download')}
                      </DownloadButton>
                    )
                  }
                >
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message={t('imports.errors.blocked')}
                  />
                  <Typography.Paragraph type="secondary">
                    {t('imports.errors.showing', { shown: batch.errors.length })}
                  </Typography.Paragraph>
                  <Table
                    size="small"
                    rowKey={(r) => `${r.row}-${r.column}-${r.code}`}
                    dataSource={batch.errors}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      { title: t('imports.errors.row'), dataIndex: 'row', width: 70 },
                      { title: t('imports.errors.column'), dataIndex: 'column' },
                      {
                        title: t('imports.errors.problem'),
                        render: (_v, r) => issueMessage(t, r),
                      },
                      {
                        title: t('imports.errors.fix'),
                        render: (_v, r) => issueHint(t, r),
                      },
                    ]}
                  />
                </Card>
              ) : (
                <Alert type="success" showIcon message={t('imports.alert.clean')} />
              )}

              {batch.warnings.length > 0 && (
                <Card size="small" title={t('imports.warnings.title', { n: batch.warningCount })}>
                  <Table
                    size="small"
                    rowKey={(r) => `${r.row}-${r.column}-${r.code}`}
                    dataSource={batch.warnings}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      { title: t('imports.errors.row'), dataIndex: 'row', width: 70 },
                      { title: t('imports.errors.column'), dataIndex: 'column' },
                      { title: t('imports.errors.problem'), render: (_v, r) => issueMessage(t, r) },
                    ]}
                  />
                </Card>
              )}

              <Card size="small" title={t('imports.preview.title', { n: batch.preview.length })}>
                {batch.preview.length === 0 ? (
                  <EmptyState title={t('imports.preview.empty')} />
                ) : (
                  <Table
                    size="small"
                    rowKey="row"
                    dataSource={batch.preview}
                    pagination={false}
                    scroll={{ x: 'max-content', y: bp === 'xs' ? 320 : 420 }}
                    columns={[
                      {
                        title: t('imports.errors.row'),
                        dataIndex: 'row',
                        width: 70,
                        fixed: 'left',
                      },
                      {
                        title: t('imports.field.status'),
                        width: 130,
                        render: (_v, r) => <RowStatusTag status={r.status} />,
                      },
                      ...batch.columns.map((c) => ({
                        title: c,
                        render: (_v: unknown, r: { values: Record<string, string> }) =>
                          r.values[c] || t('common.dash'),
                      })),
                    ]}
                  />
                )}
              </Card>

              {canDecide && (
                <Card
                  size="small"
                  style={bp === 'xs' ? { position: 'sticky', bottom: 0, zIndex: 5 } : undefined}
                >
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    {batch.duplicateRows > 0 && batch.errorRows === 0 && (
                      <div>
                        <Typography.Text strong>
                          {t('imports.approve.duplicates', { n: batch.duplicateRows })}
                        </Typography.Text>
                        <div>
                          <Radio.Group
                            value={onDuplicate}
                            onChange={(e) => setOnDuplicate(e.target.value)}
                            disabled={busy}
                          >
                            <Space direction="vertical">
                              <Radio value="skip">{t('imports.approve.skip')}</Radio>
                              <Radio value="update">{t('imports.approve.update')}</Radio>
                            </Space>
                          </Radio.Group>
                        </div>
                      </div>
                    )}
                    <Space wrap style={{ width: '100%' }}>
                      <Button
                        type="primary"
                        disabled={!batch.canApprove || reject.isPending}
                        loading={approve.isPending}
                        block={bp === 'xs'}
                        onClick={() =>
                          modal.confirm({
                            title: t('imports.approve.confirm_title'),
                            content: t('imports.approve.confirm_body', {
                              valid: formatIndianNumber(batch.validRows),
                              duplicates: formatIndianNumber(batch.duplicateRows),
                            }),
                            okText: t('imports.approve.button'),
                            cancelText: t('common.button.cancel'),
                            onOk: () => approve.mutateAsync().catch(() => undefined),
                          })
                        }
                      >
                        {approve.isPending
                          ? t('imports.approve.committing')
                          : t('imports.approve.button')}
                      </Button>
                      <Button
                        danger
                        disabled={approve.isPending}
                        loading={reject.isPending}
                        block={bp === 'xs'}
                        onClick={() =>
                          modal.confirm({
                            title: t('imports.reject.confirm_title'),
                            content: t('imports.reject.confirm_body'),
                            okText: t('imports.reject.button'),
                            cancelText: t('common.button.cancel'),
                            okButtonProps: { danger: true },
                            onOk: () => reject.mutateAsync().catch(() => undefined),
                          })
                        }
                      >
                        {t('imports.reject.button')}
                      </Button>
                      {batch.errorRows > 0 && (
                        <Link to={`/admin/imports/new/${batch.type}`}>
                          <Button block={bp === 'xs'}>{t('imports.upload_corrected')}</Button>
                        </Link>
                      )}
                    </Space>
                  </Space>
                </Card>
              )}
            </Space>
          );
        }}
      </QueryState>
    </PageContainer>
  );
}
