import { InboxOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Input,
  Progress,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
  type UploadFile,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { QueryState } from '@/components/QueryState';
import {
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  fetchImportTypes,
  uploadImport,
  type ImportType,
} from './api';

import { Back, DownloadButton, WizardSteps, typeLabel } from './wizardParts';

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
