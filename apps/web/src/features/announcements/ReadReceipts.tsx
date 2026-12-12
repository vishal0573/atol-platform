import { BellOutlined, CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons';
import {
  Button,
  Drawer,
  Flex,
  Progress,
  Select,
  Space,
  Statistic,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { useBranches } from '@/features/supply/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useBp } from '@/hooks/useBp';
import { formatDateTime } from '@/lib/dates';
import { annKeys, useReads, type ReaderRow } from './api';

/** Read-receipt report for the sender (US-M23-08): counts, names within scope, branch filter, "remind unread". */
export function ReadReceiptsDrawer({
  id,
  title,
  onClose,
}: {
  id: string | null;
  title?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const [page, setPage] = useState(1);
  const [branchId, setBranchId] = useState<string>();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const branches = useBranches();
  const reads = useReads(id ?? undefined, { page, pageSize: 25, branchId, unreadOnly });
  const branchName = new Map((branches.data?.data ?? []).map((b) => [b.id, b.name]));
  const counts = reads.data?.meta.counts;
  const pct = counts && counts.total > 0 ? Math.round((counts.read / counts.total) * 100) : 0;

  const remind = useIdempotentMutation<void, { reminded: number }>({
    mutationFn: async (_v, config) =>
      (await api.post<{ reminded: number }>(`/announcements/${id}/remind`, {}, config)).data,
    invalidate: [annKeys.all as unknown as string[]],
    onSuccess: (r) => notify.success(t('announcements.reads.reminded', { count: r.reminded })),
  });

  const columns: AdminColumn<ReaderRow>[] = [
    {
      key: 'name',
      title: t('announcements.reads.name'),
      card: 'title',
      render: (r) => r.name || '-',
    },
    {
      key: 'read',
      title: t('announcements.reads.status'),
      card: 'badge',
      render: (r) =>
        r.read ? (
          <Tag icon={<CheckCircleOutlined />} color="success">
            {t('announcements.reads.read')}
          </Tag>
        ) : (
          <Tag icon={<ClockCircleOutlined />} color="warning">
            {t('announcements.reads.unread')}
          </Tag>
        ),
    },
    {
      key: 'kind',
      title: t('announcements.reads.kind'),
      render: (r) => t(`announcements.reads.kind_${r.kind.toLowerCase()}`),
    },
    {
      key: 'branch',
      title: t('announcements.reads.branch'),
      priority: 2,
      render: (r) => (r.branchId ? (branchName.get(r.branchId) ?? '-') : '-'),
    },
    {
      key: 'at',
      title: t('announcements.reads.read_at'),
      priority: 2,
      hideInCard: (r) => !r.readAt,
      render: (r) => (r.readAt ? formatDateTime(r.readAt) : '-'),
    },
  ];

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      width={bp === 'xs' ? '100%' : 720}
      title={t('announcements.reads.title')}
      destroyOnHidden
    >
      {title && (
        <Typography.Title level={5} style={{ marginTop: 0, overflowWrap: 'anywhere' }}>
          {title}
        </Typography.Title>
      )}
      <Flex gap={24} wrap align="center" style={{ marginBottom: 16 }}>
        <Statistic title={t('announcements.reads.total')} value={counts?.total ?? 0} />
        <Statistic title={t('announcements.reads.read')} value={counts?.read ?? 0} />
        <Statistic title={t('announcements.reads.unread')} value={counts?.unread ?? 0} />
        <Progress
          type="circle"
          size={64}
          percent={pct}
          aria-label={t('announcements.reads.percent', { n: pct })}
        />
        <Button
          icon={<BellOutlined />}
          loading={remind.isPending}
          disabled={!counts || counts.unread === 0}
          onClick={() => remind.mutate()}
        >
          {t('announcements.reads.remind')}
        </Button>
      </Flex>
      <ListToolbar>
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ minWidth: 200 }}
          placeholder={t('announcements.reads.all_branches')}
          aria-label={t('announcements.reads.branch')}
          value={branchId}
          onChange={(v) => {
            setBranchId(v);
            setPage(1);
          }}
          options={(branches.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
        />
        <Space>
          <Switch
            checked={unreadOnly}
            onChange={(v) => {
              setUnreadOnly(v);
              setPage(1);
            }}
            aria-label={t('announcements.reads.unread_only')}
          />
          <span>{t('announcements.reads.unread_only')}</span>
        </Space>
      </ListToolbar>
      <AdminTable<ReaderRow>
        ariaLabel={t('announcements.reads.title')}
        query={reads}
        columns={columns}
        rowKey={(r) => `${r.kind}-${r.name}-${r.branchId ?? ''}-${r.readAt ?? ''}`}
        page={page}
        pageSize={25}
        onPageChange={(p) => setPage(p)}
        empty={{ title: t('announcements.reads.empty') }}
      />
    </Drawer>
  );
}
