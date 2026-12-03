import { DownloadOutlined, InboxOutlined, LeftOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Input,
  Progress,
  Radio,
  Result,
  Row,
  Space,
  Statistic,
  Steps,
  Table,
  Tag,
  Typography,
  Upload,
  type UploadFile,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { handleApiError, errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { EmptyState } from '@/components/EmptyState';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import {
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  approveImport,
  downloadFile,
  fetchImport,
  fetchImportTypes,
  rejectImport,
  uploadImport,
  type ImportBatch,
  type ImportType,
} from './api';
import { ImportStatusChip, RowStatusTag, formatWhen, issueHint, issueMessage } from './shared';

const STEP_KEYS = ['template', 'upload', 'review', 'done'] as const;

/** Stepper: horizontal on md+, "Step n of 4" with a progress bar on phones (design 08 s1.3). */
export function WizardSteps({ current }: { current: number }) {
  const { t } = useTranslation();
  const bp = useBp();
  if (bp === 'xs' || bp === 'sm') {
    return (
      <div style={{ marginBottom: 16 }} role="group" aria-label={t('imports.steps.aria')}>
        <Typography.Text strong>
          {t('imports.steps.of', { n: current + 1, total: STEP_KEYS.length })}
          {' - '}
          {t(`imports.steps.${STEP_KEYS[current]}`)}
        </Typography.Text>
        <Progress
          percent={Math.round(((current + 1) / STEP_KEYS.length) * 100)}
          showInfo={false}
          size="small"
        />
      </div>
    );
  }
  return (
    <Steps
      current={current}
      size="small"
      style={{ marginBottom: 24 }}
      items={STEP_KEYS.map((k) => ({ title: t(`imports.steps.${k}`) }))}
    />
  );
}

const typeLabel = (t: (k: string) => string, type: string) => t(`imports.type.${type}`);

function Back() {
  const { t } = useTranslation();
  return (
    <Link to="/admin/imports">
      <Button type="link" icon={<LeftOutlined />} style={{ paddingInline: 0 }}>
        {t('imports.back_to_centre')}
      </Button>
    </Link>
  );
}

/** Download button with its own pending state; failures surface as a translated toast. */
export function DownloadButton({
  url,
  fallbackName,
  children,
  type,
  size,
}: {
  url: string;
  fallbackName: string;
  children: React.ReactNode;
  type?: 'primary' | 'default' | 'link';
  size?: 'small' | 'middle';
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      icon={<DownloadOutlined />}
      type={type}
      size={size}
      loading={busy}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        downloadFile(url, fallbackName)
          .catch((e) => handleApiError(e))
          .finally(() => setBusy(false));
      }}
    >
      {children}
    </Button>
  );
}

// ------------------------------------------------------------------ steps 1 and 2: template, upload

export function NewImport({ type }: { type: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState<0 | 1>(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [percent, setPercent] = useState(0);

  const types = useQuery({ queryKey: ['imports', 'types'], queryFn: fetchImportTypes });
  const info = types.data?.find((x) => x.type === type);

  const upload = useMutation({
    meta: { silent: true },
    mutationFn: (f: File) => {
      setPercent(0);
      return uploadImport(
        type,
        f,
        info && !info.ready ? reason.trim() || undefined : undefined,
        setPercent,
      );
    },
    onSuccess: (batch) => {
      qc.setQueryData(['imports', 'batch', batch.id], batch);
      void qc.invalidateQueries({ queryKey: ['imports', 'history'] });
      void qc.invalidateQueries({ queryKey: ['imports', 'types'] });
      navigate(`/admin/imports/${batch.id}`, { replace: true });
    },
  });

  const pick = (f: File): false => {
    const ok = IMPORT_EXTENSIONS.some((e) => f.name.toLowerCase().endsWith(e));
    if (!ok) {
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
    return false; // never auto-upload: the user confirms first
  };
  const fileList: UploadFile[] = file
    ? [{ uid: '1', name: file.name, size: file.size, status: 'done' }]
    : [];

  const needReason = !!info && !info.ready;
  const uploadError = upload.isError ? toAppError(upload.error) : null;

  return (
    <PageContainer
      title={t('imports.wizard.title', { type: typeLabel(t, type) })}
      breadcrumbRender={false}
      content={<Back />}
    >
      <WizardSteps current={step} />
      <QueryState
        query={types}
        skeleton={{ variant: 'detail' }}
        isEmpty={(d) => !d.some((x) => x.type === type)}
        empty={{ title: t('imports.type_unavailable'), action: <Back /> }}
      >
        {() => {
          const it = info as ImportType;
          return step === 0 ? (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              {!it.ready && (
                <Alert
                  type="warning"
                  showIcon
                  message={t('imports.load_first', {
                    list: it.missingPrerequisites.map((m) => t(`imports.prereq.${m}`)).join(', '),
                  })}
                />
              )}
              <Card title={t('imports.template.title')} size="small">
                <Typography.Paragraph>{t('imports.template.body')}</Typography.Paragraph>
                <Table
                  size="small"
                  rowKey="key"
                  pagination={false}
                  scroll={{ x: 'max-content' }}
                  dataSource={it.columns}
                  columns={[
                    {
                      title: t('imports.template.column'),
                      dataIndex: 'key',
                      render: (k: string) => <Typography.Text code>{k}</Typography.Text>,
                    },
                    {
                      title: t('imports.template.required'),
                      dataIndex: 'required',
                      render: (r: boolean) =>
                        r ? <Tag color="blue">{t('imports.template.yes')}</Tag> : t('common.dash'),
                    },
                    { title: t('imports.template.example'), dataIndex: 'example' },
                    {
                      title: t('imports.template.allowed'),
                      dataIndex: 'allowed',
                      render: (a?: string[]) => a?.join(', ') ?? t('common.dash'),
                    },
                  ]}
                />
              </Card>
              <Space wrap>
                <DownloadButton
                  url={`/imports/templates/${type}`}
                  fallbackName={`atol-${type}-template.xlsx`}
                >
                  {t('imports.template.download')}
                </DownloadButton>
                <Button type="primary" onClick={() => setStep(1)}>
                  {t('imports.continue_upload')}
                </Button>
              </Space>
            </Space>
          ) : (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              {needReason && (
                <Card size="small" title={t('imports.override.title')}>
                  <Typography.Paragraph type="secondary">
                    {t('imports.override.body')}
                  </Typography.Paragraph>
                  <Input
                    value={reason}
                    maxLength={200}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('imports.override.placeholder')}
                    aria-label={t('imports.override.placeholder')}
                  />
                </Card>
              )}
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
              {uploadError && (
                <Alert
                  type="error"
                  showIcon
                  role="alert"
                  message={errorMessage(uploadError)}
                  description={
                    uploadError.code === 'IMPORT_PREREQUISITE_MISSING' ||
                    uploadError.code === 'IMPORT_FILE_INVALID'
                      ? uploadError.detail
                      : undefined
                  }
                />
              )}
              {upload.isPending && (
                <Progress
                  percent={percent}
                  status="active"
                  aria-label={t('imports.upload.progress')}
                />
              )}
              <Space wrap>
                <Button onClick={() => setStep(0)} disabled={upload.isPending}>
                  {t('imports.back')}
                </Button>
                <Button
                  type="primary"
                  loading={upload.isPending}
                  disabled={!file || (needReason && reason.trim().length < 3)}
                  onClick={() => file && !upload.isPending && upload.mutate(file)}
                >
                  {upload.isPending ? t('imports.upload.validating') : t('imports.upload.start')}
                </Button>
              </Space>
            </Space>
          );
        }}
      </QueryState>
    </PageContainer>
  );
}

// ------------------------------------------------------------------ steps 3 and 4: review, approve, done

function Counts({ b }: { b: ImportBatch }) {
  const { t } = useTranslation();
  const tiles = [
    { k: 'total', v: b.totalRows },
    { k: 'valid', v: b.validRows },
    { k: 'duplicates', v: b.duplicateRows },
    { k: 'errors', v: b.errorRows },
  ];
  return (
    <Row gutter={[16, 16]} data-testid="import-counts">
      {tiles.map((x) => (
        <Col key={x.k} xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={t(`imports.counts.${x.k}`)}
              value={x.v}
              formatter={(v) => formatIndianNumber(Number(v))}
            />
          </Card>
        </Col>
      ))}
    </Row>
  );
}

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

export default function ImportWizardPage() {
  const { type, id } = useParams();
  if (id) return <BatchReview id={id} />;
  return <NewImport type={type ?? ''} />;
}
