import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  SyncOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Flex,
  Input,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { QueryState } from '@/components/QueryState';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { fullInr } from '@/lib/money';
import { statusColours, type StatusColour } from '@/theme';
import { useAuthStore } from '@/stores/authStore';
import {
  legacyKeys,
  SYNC_STATUSES,
  useAccessLogs,
  useLegacyStatus,
  useOutstanding,
  useSyncLogs,
  type AccessLog,
  type LegacyStatus,
  type OutstandingRow,
  type SyncLog,
  type SyncStatus,
} from './api';

const STATUS_LOOK: Record<SyncStatus, { colour: StatusColour; icon: ReactNode }> = {
  OK: { colour: 'green', icon: <CheckCircleFilled /> },
  PARTIAL: { colour: 'amber', icon: <ExclamationCircleFilled /> },
  FAILED: { colour: 'red', icon: <CloseCircleFilled /> },
  RUNNING: { colour: 'blue', icon: <SyncOutlined spin /> },
  RETRYING: { colour: 'orange', icon: <ClockCircleFilled /> },
};

/** Colour, icon and text together (never colour alone). The Hindi labels sit in the legacy locale file. */
export function SyncStatusTag({ status }: { status: SyncStatus }) {
  const { t } = useTranslation();
  const look = STATUS_LOOK[status];
  const c = statusColours[look.colour];
  return (
    <Tag
      icon={<span style={{ color: c.solid }}>{look.icon}</span>}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, borderRadius: 999 }}
    >
      {t(`legacy.status.${status}`)}
    </Tag>
  );
}

const when = (v: string | null) => (v ? formatDateTime(v) : '-');

function Overview({ status }: { status: LegacyStatus }) {
  const { t } = useTranslation();
  const bal = status.balanceSync;
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {!status.enabled && (
        <Alert
          type="info"
          showIcon
          message={t('legacy.off.title')}
          description={t('legacy.off.body')}
        />
      )}
      {status.enabled && bal.stale && (
        <Alert
          type="warning"
          showIcon
          message={t('legacy.stale.title')}
          description={
            bal.lastSyncAt
              ? t('legacy.stale.body', {
                  hours: bal.staleAfterHours,
                  at: formatDateTime(bal.lastSyncAt),
                })
              : t('legacy.stale.never')
          }
        />
      )}
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title={t('legacy.mode.title')} value={t(`legacy.mode.${status.mode}`)} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title={t('legacy.tokens.issued')} value={status.tokens.issued} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title={t('legacy.tokens.consumed')} value={status.tokens.consumed} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title={t('legacy.tokens.rejected24h')}
              value={status.tokens.rejected24h}
              valueStyle={status.tokens.rejected24h ? { color: statusColours.red.text } : undefined}
            />
          </Card>
        </Col>
      </Row>
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => `${r.direction}-${r.entity}`}
        dataSource={status.entities}
        scroll={{ x: 'max-content' }}
        aria-label={t('legacy.entities.title')}
        columns={[
          {
            title: t('legacy.col.entity'),
            render: (_: unknown, r) => t(`legacy.entity.${r.entity}`),
          },
          {
            title: t('legacy.col.direction'),
            render: (_: unknown, r) => t(`legacy.direction.${r.direction}`),
          },
          {
            title: t('legacy.col.status'),
            render: (_: unknown, r) =>
              r.lastStatus ? (
                <SyncStatusTag status={r.lastStatus} />
              ) : (
                <Typography.Text type="secondary">{t('legacy.never')}</Typography.Text>
              ),
          },
          { title: t('legacy.col.lastOk'), render: (_: unknown, r) => when(r.lastOkAt) },
          { title: t('legacy.col.failed24h'), dataIndex: 'failed24h', align: 'right' },
        ]}
      />
    </Space>
  );
}

function SyncLogTab({ canRetry }: { canRetry: boolean }) {
  const { t } = useTranslation();
  const list = useListParams();
  const status = list.filters['status'];
  const query = useSyncLogs({ page: list.page, pageSize: list.pageSize, status });
  const [open, setOpen] = useState<SyncLog | null>(null);

  const retry = useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) =>
      (await api.post(`/integration/legacy/sync-logs/${id}/retry`, {}, config)).data,
    invalidate: [legacyKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('legacy.retry.started')),
  });
  const doRetry = (id: string) =>
    retry.mutate(id, { onError: (e) => notify.error(errorMessage(toAppError(e))) });

  const columns: AdminColumn<SyncLog>[] = [
    {
      key: 'entity',
      title: t('legacy.col.entity'),
      card: 'title',
      render: (r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{t(`legacy.entity.${r.entity}`)}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t(`legacy.direction.${r.direction}`)} · {r.mode}
            {r.fileName ? ` · ${r.fileName}` : ''}
          </Typography.Text>
        </Space>
      ),
    },
    {
      key: 'status',
      title: t('legacy.col.status'),
      card: 'badge',
      render: (r) => <SyncStatusTag status={r.status} />,
    },
    {
      key: 'counts',
      title: t('legacy.col.records'),
      priority: 2,
      render: (r) =>
        t('legacy.records', { ok: r.recordsOk, failed: r.recordsFailed, total: r.recordsTotal }),
    },
    { key: 'at', title: t('legacy.col.started'), priority: 2, render: (r) => when(r.startedAt) },
    {
      key: 'attempt',
      title: t('legacy.col.attempt'),
      priority: 3,
      render: (r) =>
        r.status === 'RETRYING' && r.nextRetryAt
          ? t('legacy.attempt.next', {
              n: r.attempt,
              max: r.maxAttempts,
              at: formatDateTime(r.nextRetryAt),
            })
          : `${r.attempt}/${r.maxAttempts}`,
    },
    {
      key: 'actions',
      title: '',
      card: 'actions',
      render: (r) => (
        <Space wrap>
          <Button size="small" onClick={() => setOpen(r)}>
            {t('legacy.details')}
          </Button>
          {canRetry &&
            (r.status === 'FAILED' || r.status === 'PARTIAL') &&
            r.trigger !== 'LEGACY_PUSH' && (
              <Popconfirm
                title={t('legacy.retry.confirm')}
                okText={t('legacy.retry.action')}
                cancelText={t('common.button.cancel')}
                onConfirm={() => doRetry(r.id)}
              >
                <Button
                  size="small"
                  type="primary"
                  loading={retry.isPending && retry.variables === r.id}
                >
                  {t('legacy.retry.action')}
                </Button>
              </Popconfirm>
            )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <Flex gap={8} wrap style={{ marginBottom: 12 }}>
        <Select
          allowClear
          style={{ minWidth: 180 }}
          placeholder={t('legacy.filter.status')}
          aria-label={t('legacy.filter.status')}
          value={status}
          onChange={(v) => list.setFilter('status', v)}
          options={SYNC_STATUSES.map((s) => ({ value: s, label: t(`legacy.status.${s}`) }))}
        />
      </Flex>
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.onPageChange}
        ariaLabel={t('legacy.tab.sync')}
        empty={{ filtered: !!status, title: t('legacy.sync.empty'), onClearFilters: list.clear }}
      />
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? t(`legacy.entity.${open.entity}`) : ''}
        width={Math.min(560, window.innerWidth)}
      >
        {open && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('legacy.col.status')}>
                <SyncStatusTag status={open.status} />
              </Descriptions.Item>
              <Descriptions.Item label={t('legacy.col.started')}>
                {when(open.startedAt)}
              </Descriptions.Item>
              <Descriptions.Item label={t('legacy.col.finished')}>
                {when(open.finishedAt)}
              </Descriptions.Item>
              <Descriptions.Item label={t('legacy.col.attempt')}>
                {open.attempt}/{open.maxAttempts}
              </Descriptions.Item>
              <Descriptions.Item label={t('legacy.col.trigger')}>
                {t(`legacy.trigger.${open.trigger}`, { defaultValue: open.trigger })}
              </Descriptions.Item>
              {open.error && (
                <Descriptions.Item label={t('legacy.col.error')}>
                  <code>{open.error}</code>
                </Descriptions.Item>
              )}
            </Descriptions>
            {open.errors?.length ? (
              <Table
                size="small"
                pagination={false}
                rowKey={(r) => `${r.ref}-${r.code}`}
                dataSource={open.errors}
                scroll={{ x: 'max-content' }}
                columns={[
                  { title: t('legacy.col.ref'), dataIndex: 'ref' },
                  { title: t('legacy.col.code'), dataIndex: 'code' },
                  { title: t('legacy.col.message'), dataIndex: 'message' },
                ]}
              />
            ) : (
              <Typography.Text type="secondary">{t('legacy.no_row_errors')}</Typography.Text>
            )}
          </Space>
        )}
      </Drawer>
    </>
  );
}

function TokenLogTab() {
  const { t } = useTranslation();
  const list = useListParams();
  const [rejectedOnly, setRejectedOnly] = useState(false);
  const query = useAccessLogs({
    page: list.page,
    pageSize: list.pageSize,
    outcome: rejectedOnly ? 'REJECTED' : undefined,
  });
  const columns: AdminColumn<AccessLog>[] = [
    { key: 'at', title: t('legacy.col.at'), card: 'title', render: (r) => formatDateTime(r.at) },
    {
      key: 'kind',
      title: t('legacy.col.kind'),
      render: (r) => t(`legacy.kind.${r.kind}`, { defaultValue: r.kind }),
    },
    {
      key: 'outcome',
      title: t('legacy.col.outcome'),
      card: 'badge',
      render: (r) => (
        <Tag
          icon={r.outcome === 'OK' ? <CheckCircleFilled /> : <CloseCircleFilled />}
          color={r.outcome === 'OK' ? 'success' : 'error'}
        >
          {t(`legacy.outcome.${r.outcome}`)}
        </Tag>
      ),
    },
    {
      key: 'reason',
      title: t('legacy.col.reason'),
      priority: 2,
      render: (r) => (r.reason ? t(`legacy.reason.${r.reason}`, { defaultValue: r.reason }) : '-'),
    },
    {
      key: 'hint',
      title: t('legacy.col.token'),
      priority: 2,
      render: (r) => (r.tokenHint ? `…${r.tokenHint}` : '-'),
    },
    { key: 'ip', title: t('legacy.col.ip'), priority: 3, render: (r) => r.ip ?? '-' },
  ];
  return (
    <>
      <Flex gap={8} align="center" style={{ marginBottom: 12 }}>
        <Switch
          checked={rejectedOnly}
          onChange={(v) => (setRejectedOnly(v), list.onPageChange(1, list.pageSize))}
          aria-label={t('legacy.filter.rejected')}
        />
        <span>{t('legacy.filter.rejected')}</span>
      </Flex>
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.onPageChange}
        ariaLabel={t('legacy.tab.tokens')}
        empty={{ title: t('legacy.tokenlog.empty') }}
      />
    </>
  );
}

/** Read-only client balances. Only mounted for roles holding the outstanding field group (the API refuses everyone else). */
function OutstandingTab() {
  const { t } = useTranslation();
  const list = useListParams();
  const [staleOnly, setStaleOnly] = useState(false);
  const query = useOutstanding(
    {
      page: list.page,
      pageSize: list.pageSize,
      q: list.search || undefined,
      stale: staleOnly || undefined,
    },
    true,
  );
  const columns: AdminColumn<OutstandingRow>[] = [
    {
      key: 'name',
      title: t('legacy.col.client'),
      card: 'title',
      render: (r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{r.name}</Typography.Text>
          {r.code && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {r.code}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      key: 'amount',
      title: t('legacy.col.outstanding'),
      align: 'right',
      render: (r) =>
        r.available && r.outstandingPaise !== null ? (
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fullInr(r.outstandingPaise)}</span>
        ) : (
          <Typography.Text type="secondary">{t('legacy.outstanding.na')}</Typography.Text>
        ),
    },
    {
      key: 'asof',
      title: t('legacy.col.asOf'),
      card: 'badge',
      render: (r) => (
        <Space size={4} wrap>
          {r.syncedAt ? <span>{formatDateTime(r.syncedAt)}</span> : null}
          {r.available && r.stale && (
            <Tag icon={<ClockCircleFilled />} color="warning">
              {t('legacy.outstanding.stale')}
            </Tag>
          )}
        </Space>
      ),
    },
  ];
  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={t('legacy.outstanding.readonly')}
      />
      <Flex gap={12} wrap align="center" style={{ marginBottom: 12 }}>
        <Input.Search
          allowClear
          style={{ maxWidth: 320 }}
          placeholder={t('legacy.outstanding.search')}
          aria-label={t('legacy.outstanding.search')}
          onSearch={(v) => list.setSearch(v)}
        />
        <Space>
          <Switch
            checked={staleOnly}
            onChange={(v) => (setStaleOnly(v), list.onPageChange(1, list.pageSize))}
            aria-label={t('legacy.outstanding.staleOnly')}
          />
          <span>{t('legacy.outstanding.staleOnly')}</span>
        </Space>
      </Flex>
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.onPageChange}
        ariaLabel={t('legacy.tab.outstanding')}
        empty={{
          filtered: !!list.search || staleOnly,
          title: t('legacy.outstanding.empty'),
          onClearFilters: () => (list.clear(), setStaleOnly(false)),
        }}
      />
    </>
  );
}

/** W-INT-01 / ATOL-628: integration monitor (status, sync log with admin retry, token log) and the read-only outstanding display. */
export default function LegacyPage() {
  const { t } = useTranslation();
  const status = useLegacyStatus();
  const canRetry = usePermission('integration.manage');
  const canClients = usePermission('clients.view');
  const hasGroup = useAuthStore((s) => !!s.me?.fieldGroups?.includes('outstanding'));
  const showOutstanding = canClients && hasGroup;

  return (
    <PageContainer title={t('legacy.title')} content={t('legacy.intro')}>
      <QueryState query={status}>
        {(s) => (
          <Tabs
            items={[
              {
                key: 'overview',
                label: t('legacy.tab.overview'),
                children: <Overview status={s} />,
              },
              {
                key: 'sync',
                label: t('legacy.tab.sync'),
                children: <SyncLogTab canRetry={canRetry} />,
              },
              { key: 'tokens', label: t('legacy.tab.tokens'), children: <TokenLogTab /> },
              ...(showOutstanding
                ? [
                    {
                      key: 'outstanding',
                      label: t('legacy.tab.outstanding'),
                      children: <OutstandingTab />,
                    },
                  ]
                : []),
            ]}
          />
        )}
      </QueryState>
    </PageContainer>
  );
}
