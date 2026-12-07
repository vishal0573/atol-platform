import { StopOutlined } from '@ant-design/icons';
import { Button, Popconfirm, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { StatusChip } from '@/components/StatusChip';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { formatDateTime } from '@/lib/dates';
import { approvalKeys, useMyRequests, type MyRequest } from './api';
import { ChangeDiff } from './ChangeDiff';

/** The requester's own requests, newest first: still waiting, applied, rejected (with the reason) or withdrawn. */
export function MyRequests() {
  const { t } = useTranslation();
  const query = useMyRequests();
  const cancel = useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) => (await api.post(`/approvals/${id}/cancel`, {}, config)).data,
    invalidate: [approvalKeys.all as unknown as string[]],
  });

  const columns: AdminColumn<MyRequest>[] = [
    {
      key: 'title',
      title: t('approvals.col.item'),
      card: 'title',
      render: (r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>
            {r.title ?? t(`approvals.type.${r.type.toLowerCase()}`)}
          </Typography.Text>
          <Tag>{t(`approvals.type.${r.type.toLowerCase()}`)}</Tag>
        </Space>
      ),
    },
    {
      key: 'detail',
      title: t('approvals.col.detail'),
      render: (r) => (
        <Space direction="vertical" size={0}>
          {r.detail && <ChangeDiff detail={r.detail} />}
          {r.reason && <Typography.Text type="secondary">{r.reason}</Typography.Text>}
        </Space>
      ),
    },
    {
      key: 'status',
      title: t('approvals.col.status'),
      card: 'badge',
      render: (r) => (
        <Space direction="vertical" size={0}>
          <StatusChip entity="approval_request" status={r.status.toLowerCase() as 'pending'} />
          {r.decisionNote && (
            <Typography.Text type="secondary">
              {t('approvals.mine.note', { note: r.decisionNote })}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      key: 'when',
      title: t('approvals.col.requested_at'),
      priority: 2,
      render: (r) => (
        <Space direction="vertical" size={0}>
          <span>{formatDateTime(r.requestedAt)}</span>
          {r.decidedAt && (
            <Typography.Text type="secondary">
              {t('approvals.mine.decided', { at: formatDateTime(r.decidedAt) })}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      key: 'actions',
      title: t('approvals.col.actions'),
      card: 'actions',
      render: (r) =>
        r.status === 'PENDING' ? (
          <Popconfirm
            title={t('approvals.mine.withdraw_confirm')}
            okText={t('approvals.mine.withdraw')}
            onConfirm={async () => {
              await cancel.mutateAsync(r.id);
              notify.success(t('approvals.mine.withdrawn'));
            }}
          >
            <Button icon={<StopOutlined />} loading={cancel.isPending}>
              {t('approvals.mine.withdraw')}
            </Button>
          </Popconfirm>
        ) : null,
    },
  ];

  return (
    <AdminTable
      query={query}
      columns={columns}
      rowKey={(r) => r.id}
      pageSize={50}
      ariaLabel={t('approvals.tab.mine')}
      empty={{ title: t('approvals.mine.empty') }}
    />
  );
}
