import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { PageContainer, ProTable, type ProColumns } from '@ant-design/pro-components';
import { App, Button, Input, Modal, Select, Space, Tag } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { toAppError } from '@/api/problem';
import { errorMessage } from '@/api/errorHandler';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Forbidden } from '@/components/Forbidden';
import { PageSkeleton } from '@/components/PageSkeleton';
import { usePermission } from '@/hooks/usePermission';
import {
  useDeletionRequests,
  useProcessDeletion,
  type DeletionRequest,
  type DeletionStatus,
} from './api';

const STATUSES: DeletionStatus[] = ['REQUESTED', 'COMPLETED', 'REJECTED', 'CANCELLED'];

// colour + icon + label together (never colour alone)
const STATUS_VIEW: Record<DeletionStatus, { color: string; icon: ReactNode }> = {
  REQUESTED: { color: 'gold', icon: <ClockCircleOutlined /> },
  COMPLETED: { color: 'green', icon: <CheckCircleOutlined /> },
  REJECTED: { color: 'red', icon: <CloseCircleOutlined /> },
  CANCELLED: { color: 'default', icon: <StopOutlined /> },
};

type Target = { row: DeletionRequest; action: 'complete' | 'reject' } | null;

/** Admin: account deletion requests (Play Store data-deletion policy). Gated like user access (access.sessions). */
export default function AccountDeletionRequestsPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const allowed = usePermission('access.sessions');
  const [sp, setSp] = useSearchParams();
  const status = (sp.get('status') as DeletionStatus | null) ?? undefined;
  const page = Number(sp.get('page') ?? 1) || 1;
  const pageSize = Number(sp.get('pageSize') ?? 25) || 25;
  const query = useDeletionRequests({ status, page, pageSize });
  const complete = useProcessDeletion('complete');
  const reject = useProcessDeletion('reject');
  const [target, setTarget] = useState<Target>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(false);

  if (!allowed) return <Forbidden />;
  if (query.data === undefined) {
    if (query.isError)
      return (
        <PageContainer title={t('deletion.title')}>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </PageContainer>
      );
    return <PageSkeleton variant="list" />;
  }

  const fmt = (v: string | null) =>
    v
      ? new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(v))
      : t('common.dash');

  const busy = complete.isPending || reject.isPending;
  const close = () => {
    setTarget(null);
    setNote('');
    setNoteError(false);
  };

  const submit = async () => {
    if (!target) return;
    const trimmed = note.trim();
    if (target.action === 'reject' && !trimmed) {
      setNoteError(true);
      return;
    }
    try {
      await (target.action === 'complete' ? complete : reject).mutateAsync({
        id: target.row.id,
        note: trimmed || undefined,
      });
      void message.success(t(`deletion.${target.action}.done`));
      close();
    } catch (e) {
      void message.error(errorMessage(toAppError(e)));
    }
  };

  const columns: ProColumns<DeletionRequest>[] = [
    { title: t('deletion.col.user'), key: 'user', render: (_, r) => r.user.name },
    {
      title: t('deletion.col.role'),
      key: 'type',
      render: (_, r) => t(`deletion.user_type.${r.user.type}`),
    },
    { title: t('deletion.col.phone'), key: 'mobile', render: (_, r) => r.user.mobile ?? '-' },
    {
      title: t('deletion.col.reason'),
      key: 'reason',
      ellipsis: true,
      render: (_, r) => r.reason || t('deletion.no_reason'),
    },
    {
      title: t('deletion.col.requested'),
      key: 'requestedAt',
      render: (_, r) => fmt(r.requestedAt),
    },
    {
      title: t('deletion.col.due'),
      key: 'dueBy',
      render: (_, r) => fmt(r.dueBy),
    },
    {
      title: t('deletion.col.processed'),
      key: 'processedAt',
      render: (_, r) => fmt(r.processedAt),
    },
    {
      title: t('deletion.col.status'),
      key: 'status',
      render: (_, r) => (
        <Tag color={STATUS_VIEW[r.status].color} icon={STATUS_VIEW[r.status].icon}>
          {t(`deletion.status.${r.status}`)}
        </Tag>
      ),
    },
    {
      title: t('deletion.col.actions'),
      key: 'actions',
      render: (_, r) =>
        r.status === 'REQUESTED' ? (
          <Space>
            <Button size="small" danger onClick={() => setTarget({ row: r, action: 'complete' })}>
              {t('deletion.complete.action')}
            </Button>
            <Button size="small" onClick={() => setTarget({ row: r, action: 'reject' })}>
              {t('deletion.reject.action')}
            </Button>
          </Space>
        ) : (
          t('common.dash')
        ),
    },
  ];

  const patch = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setSp(p, { replace: true });
  };

  const rows = query.data.data;
  return (
    <PageContainer title={t('deletion.title')} content={t('deletion.hint')}>
      <ProTable<DeletionRequest>
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={query.isFetching}
        search={false}
        options={false}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: <EmptyState filtered={!!status} title={t('deletion.empty')} />,
        }}
        toolBarRender={() => [
          <Select
            key="status"
            allowClear
            value={status}
            onChange={(v) => patch({ status: v, page: undefined })}
            placeholder={t('deletion.col.status')}
            aria-label={t('deletion.col.status')}
            style={{ width: 180 }}
            options={STATUSES.map((s) => ({ value: s, label: t(`deletion.status.${s}`) }))}
          />,
        ]}
        pagination={{
          current: page,
          pageSize,
          total: query.data.meta?.total ?? rows.length,
          showSizeChanger: true,
          onChange: (p, ps) => patch({ page: String(p), pageSize: String(ps) }),
        }}
      />
      <Modal
        open={!!target}
        title={target ? t(`deletion.${target.action}.title`) : ''}
        okText={target ? t(`deletion.${target.action}.ok`) : ''}
        cancelText={t('deletion.cancel')}
        okButtonProps={{ danger: target?.action === 'complete', loading: busy }}
        cancelButtonProps={{ disabled: busy }}
        onOk={() => void submit()}
        onCancel={close}
        maskClosable={!busy}
        destroyOnClose
      >
        {target && (
          <Space direction="vertical" style={{ width: '100%' }}>
            <span>{t(`deletion.${target.action}.body`, { name: target.row.user.name })}</span>
            <Input.TextArea
              rows={3}
              maxLength={500}
              value={note}
              status={noteError ? 'error' : undefined}
              onChange={(e) => {
                setNote(e.target.value);
                setNoteError(false);
              }}
              placeholder={t(`deletion.${target.action}.note`)}
              aria-label={t(`deletion.${target.action}.note`)}
            />
            {noteError && <span role="alert">{t('deletion.reject.note_required')}</span>}
          </Space>
        )}
      </Modal>
    </PageContainer>
  );
}
