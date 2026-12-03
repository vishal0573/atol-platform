import { InboxOutlined, LeftOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Progress,
  Radio,
  Result,
  Row,
  Space,
  Statistic,
  Table,
  Typography,
  Upload,
  type UploadFile,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { EmptyState } from '@/components/EmptyState';
import { QueryState } from '@/components/QueryState';
import { IMPORT_EXTENSIONS, IMPORT_MAX_BYTES, type ImportBatch } from '@/features/imports/api';
import { DownloadButton, WizardSteps } from '@/features/imports/ImportWizard';
import {
  ImportStatusChip,
  RowStatusTag,
  formatWhen,
  issueHint,
  issueMessage,
} from '@/features/imports/shared';
import { useBp } from '@/hooks/useBp';
import { quoteKeys } from './api';

const idem = () => ({ headers: { 'Idempotency-Key': crypto.randomUUID() } });

function Back() {
  const { t } = useTranslation();
  return (
    <Link to="/placements">
      <Button type="link" icon={<LeftOutlined />} style={{ paddingInline: 0 }}>
        {t('quotes.import.back')}
      </Button>
    </Link>
  );
}

function Upload1() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState<0 | 1>(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const upload = useMutation({
    meta: { silent: true },
    mutationFn: async (f: File) => {
      setPercent(0);
      const body = new FormData();
      body.append('file', f);
      return (
        await api.post<ImportBatch>('/quotes/import', body, {
          ...idem(),
          timeout: 120_000,
          onUploadProgress: (e) => e.total && setPercent(Math.round((e.loaded / e.total) * 100)),
        })
      ).data;
    },
    onSuccess: (b) => navigate(`/quotes/import/${b.id}`, { replace: true }),
  });
  const pick = (f: File): false => {
    if (!IMPORT_EXTENSIONS.some((e) => f.name.toLowerCase().endsWith(e))) {
      setFile(null);
      setFileError(t('imports.upload.err_type'));
    } else if (f.size > IMPORT_MAX_BYTES) {
      setFile(null);
      setFileError(t('imports.upload.err_size'));
    } else {
      setFile(f);
      setFileError(null);
      upload.reset();
    }
    return false;
  };
  const fileList: UploadFile[] = file
    ? [{ uid: '1', name: file.name, size: file.size, status: 'done' }]
    : [];
  const err = upload.isError ? toAppError(upload.error) : null;
  return (
    <PageContainer title={t('quotes.import.title')} breadcrumbRender={false} content={<Back />}>
      <WizardSteps current={step} />
      {step === 0 ? (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Card size="small" title={t('quotes.import.template_title')}>
            <Typography.Paragraph>{t('quotes.import.template_body')}</Typography.Paragraph>
          </Card>
          <Space wrap>
            <DownloadButton url="/quotes/import/template" fallbackName="atol-quotes-template.xlsx">
              {t('imports.template.download')}
            </DownloadButton>
            <Button type="primary" onClick={() => setStep(1)}>
              {t('imports.continue_upload')}
            </Button>
          </Space>
        </Space>
      ) : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Upload.Dragger
            accept={IMPORT_EXTENSIONS.join(',')}
            multiple={false}
            maxCount={1}
            beforeUpload={pick}
            fileList={fileList}
            onRemove={() => {
              setFile(null);
              upload.reset();
            }}
            disabled={upload.isPending}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">{t('imports.upload.drop')}</p>
            <p className="ant-upload-hint">{t('imports.upload.limits')}</p>
          </Upload.Dragger>
          {fileError && <Alert type="error" showIcon role="alert" message={fileError} />}
          {err && <Alert type="error" showIcon role="alert" message={errorMessage(err)} />}
          {upload.isPending && (
            <Progress percent={percent} status="active" aria-label={t('imports.upload.progress')} />
          )}
          <Space wrap>
            <Button onClick={() => setStep(0)} disabled={upload.isPending}>
              {t('imports.back')}
            </Button>
            <Button
              type="primary"
              loading={upload.isPending}
              disabled={!file}
              onClick={() => file && !upload.isPending && upload.mutate(file)}
            >
              {upload.isPending ? t('imports.upload.validating') : t('imports.upload.start')}
            </Button>
          </Space>
        </Space>
      )}
    </PageContainer>
  );
}

function Review({ id }: { id: string }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const bp = useBp();
  const [onDuplicate, setOnDuplicate] = useState<'skip' | 'update'>('skip');
  const key = ['quotes', 'import', id] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<ImportBatch>(`/quotes/import/${id}`)).data,
    refetchInterval: (q) =>
      q.state.data?.status === 'APPROVED' || q.state.data?.status === 'UPLOADED' ? 3000 : false,
  });
  const done = (b: ImportBatch) => {
    qc.setQueryData(key, b);
    void qc.invalidateQueries({ queryKey: quoteKeys.all });
  };
  const approve = useMutation({
    mutationFn: async () =>
      (await api.post<ImportBatch>(`/quotes/import/${id}/approve`, { onDuplicate }, idem())).data,
    onSuccess: (b) => {
      done(b);
      notify.success(t('quotes.import.committed_toast'));
    },
    onError: () => void query.refetch(),
  });
  const reject = useMutation({
    mutationFn: async () =>
      (await api.post<ImportBatch>(`/quotes/import/${id}/reject`, {}, idem())).data,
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
      title={t('quotes.import.title')}
      breadcrumbRender={false}
      content={<Back />}
      extra={b ? [<ImportStatusChip key="s" status={b.status} />] : undefined}
    >
      <WizardSteps current={step} />
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(batch) => {
          if (batch.status === 'COMMITTED')
            return (
              <Result
                status="success"
                title={t('imports.done.committed_title')}
                subTitle={
                  batch.result
                    ? t('imports.done.committed_body', {
                        created: formatIndianNumber(batch.result.created),
                        updated: formatIndianNumber(batch.result.updated),
                        skipped: formatIndianNumber(batch.result.skipped),
                      })
                    : undefined
                }
                extra={
                  <Link to="/quotes/import">
                    <Button type="primary">{t('imports.import_another')}</Button>
                  </Link>
                }
              />
            );
          if (batch.status === 'REJECTED')
            return (
              <Result
                status="info"
                title={t('imports.done.rejected_title')}
                subTitle={t('imports.done.rejected_body')}
                extra={
                  <Link to="/quotes/import">
                    <Button type="primary">{t('imports.import_another')}</Button>
                  </Link>
                }
              />
            );
          const busy = approve.isPending || reject.isPending;
          const canDecide = batch.status === 'VALIDATED' || batch.status === 'FAILED';
          const tiles = [
            ['total', batch.totalRows],
            ['valid', batch.validRows],
            ['duplicates', batch.duplicateRows],
            ['errors', batch.errorRows],
          ] as const;
          return (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Typography.Text type="secondary">
                {batch.fileName} - {formatWhen(batch.createdAt)}
              </Typography.Text>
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
              <Row gutter={[16, 16]}>
                {tiles.map(([k, v]) => (
                  <Col key={k} xs={12} md={6}>
                    <Card size="small">
                      <Statistic
                        title={t(`imports.counts.${k}`)}
                        value={v}
                        formatter={(x) => formatIndianNumber(Number(x))}
                      />
                    </Card>
                  </Col>
                ))}
              </Row>
              {batch.errorRows > 0 ? (
                <Card
                  size="small"
                  title={t('imports.errors.title', { n: formatIndianNumber(batch.errorRows) })}
                  extra={
                    batch.errorFileId && (
                      <DownloadButton
                        url={`/quotes/import/${batch.id}/error-file`}
                        fallbackName="errors-quotes.xlsx"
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
                  <Table
                    size="small"
                    rowKey={(r) => `${r.row}-${r.column}-${r.code}`}
                    dataSource={batch.errors}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      { title: t('imports.errors.row'), dataIndex: 'row', width: 70 },
                      { title: t('imports.errors.column'), dataIndex: 'column' },
                      { title: t('imports.errors.problem'), render: (_v, r) => issueMessage(t, r) },
                      { title: t('imports.errors.fix'), render: (_v, r) => issueHint(t, r) },
                    ]}
                  />
                </Card>
              ) : (
                <Alert type="success" showIcon message={t('imports.alert.clean')} />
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
                      <Radio.Group
                        value={onDuplicate}
                        onChange={(e) => setOnDuplicate(e.target.value)}
                        disabled={busy}
                      >
                        <Space direction="vertical">
                          <Radio value="skip">{t('imports.approve.skip')}</Radio>
                          <Radio value="update">{t('quotes.import.update')}</Radio>
                        </Space>
                      </Radio.Group>
                    )}
                    <Space wrap>
                      <Button
                        type="primary"
                        disabled={!batch.canApprove || reject.isPending}
                        loading={approve.isPending}
                        block={bp === 'xs'}
                        onClick={() =>
                          modal.confirm({
                            title: t('quotes.import.confirm_title'),
                            content: t('quotes.import.confirm_body', {
                              valid: formatIndianNumber(batch.validRows),
                            }),
                            okText: t('quotes.import.approve'),
                            cancelText: t('common.button.cancel'),
                            onOk: () => approve.mutateAsync().catch(() => undefined),
                          })
                        }
                      >
                        {approve.isPending
                          ? t('imports.approve.committing')
                          : t('quotes.import.approve')}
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
                        <Link to="/quotes/import">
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

/** W-QUO-06: Excel rate sheet -> preview with errors -> approve into the grid (same flow as the master imports). */
export default function QuoteImportPage() {
  const { id } = useParams();
  return id ? <Review id={id} /> : <Upload1 />;
}
