import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Col,
  Flex,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatInr } from '@atol/shared';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { useBranchLookup } from '@/features/enquiries/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { formatMobile } from '@/lib/phone';
import { brand, neutral, statusColours } from '@/theme';
import { useCostSummary, useMessageLog, waKeys, type CostSummary, type MessageRow } from './api';

export const monthNow = (): string => dayjs().format('YYYY-MM');

/**
 * Cost per branch for the month as one-colour horizontal bars (single series, magnitude, no legend
 * needed), every bar labelled with its value, plus a table view of the same numbers.
 */
function BranchCost({ data }: { data: CostSummary }) {
  const { t } = useTranslation();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const rows = [...data.byBranch]
    .map((b) => ({ ...b, name: b.branchName ?? t('wa.cost.unattributed') }))
    .sort((a, b) => b.costPaise - a.costPaise);
  const max = Math.max(1, ...rows.map((r) => r.costPaise));
  return (
    <Card
      size="small"
      title={t('wa.cost.by_branch', { month: data.month })}
      extra={
        <Segmented
          size="small"
          value={view}
          onChange={(v) => setView(v as 'chart' | 'table')}
          options={[
            { value: 'chart', label: t('wa.cost.view_chart') },
            { value: 'table', label: t('wa.cost.view_table') },
          ]}
          aria-label={t('wa.cost.view')}
        />
      }
    >
      {rows.length === 0 ? (
        <Typography.Text type="secondary">{t('wa.cost.none')}</Typography.Text>
      ) : view === 'chart' ? (
        <div
          role="img"
          aria-label={t('wa.cost.chart_aria', { count: rows.length })}
          data-testid="cost-bars"
        >
          {rows.map((r) => (
            <div key={r.branchId ?? 'none'} style={{ marginBottom: 10 }}>
              <Flex justify="space-between" gap={8}>
                <Typography.Text ellipsis style={{ minWidth: 0 }}>
                  {r.name}
                </Typography.Text>
                <Typography.Text strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatInr(r.costPaise, { showPaise: true })}
                </Typography.Text>
              </Flex>
              <div style={{ background: neutral.grey100, borderRadius: 4, height: 10 }}>
                <div
                  style={{
                    width: `${Math.max(2, (r.costPaise / max) * 100)}%`,
                    height: 10,
                    background: brand.blue,
                    borderRadius: '0 4px 4px 0',
                  }}
                />
              </div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('wa.cost.messages', { count: r.messages })}
              </Typography.Text>
            </div>
          ))}
        </div>
      ) : (
        <Table
          size="small"
          pagination={false}
          rowKey={(r) => r.branchId ?? 'none'}
          dataSource={rows}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('tasks.board.branch'), dataIndex: 'name' },
            { title: t('wa.cost.messages_col'), dataIndex: 'messages', align: 'right' },
            {
              title: t('wa.cost.amount'),
              dataIndex: 'costPaise',
              align: 'right',
              render: (v: number) => formatInr(v, { showPaise: true }),
            },
          ]}
        />
      )}
    </Card>
  );
}

function CostTab() {
  const { t } = useTranslation();
  const [month, setMonth] = useState(monthNow());
  const query = useCostSummary(month);
  const months = Array.from({ length: 6 }, (_, i) =>
    dayjs().subtract(i, 'month').format('YYYY-MM'),
  );
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Select
        value={month}
        onChange={setMonth}
        style={{ width: 160 }}
        aria-label={t('wa.cost.month')}
        options={months.map((m) => ({
          value: m,
          label: dayjs(m + '-01')
            .locale('en')
            .format('MMM YYYY'),
        }))}
      />
      <QueryState query={query} skeleton={{ variant: 'dashboard' }}>
        {(d) => {
          const used = d.budget.usedPercent;
          const warn = d.budget.levelsCrossed.length > 0;
          return (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Row gutter={[16, 16]}>
                {[
                  ['wa.cost.total', formatInr(d.totals.costPaise, { showPaise: true })],
                  [
                    'wa.cost.gst',
                    formatInr(d.totals.gstPaise, { showPaise: true }),
                    { gst: d.gstPercent },
                  ],
                  ['wa.cost.with_gst', formatInr(d.totals.totalWithGstPaise, { showPaise: true })],
                  ['wa.cost.sent', String(d.totals.messages)],
                ].map(([k, v, p]) => (
                  <Col key={k as string} xs={24} sm={12} lg={6}>
                    <Card size="small">
                      <Statistic
                        title={t(k as string, (p ?? {}) as Record<string, unknown>)}
                        value={v as string}
                        valueStyle={{ fontVariantNumeric: 'tabular-nums', fontSize: 24 }}
                      />
                    </Card>
                  </Col>
                ))}
              </Row>
              <Card size="small" title={t('wa.cost.budget')}>
                {used === null ? (
                  <Typography.Text type="secondary">{t('wa.cost.budget_none')}</Typography.Text>
                ) : (
                  <>
                    <Progress
                      percent={Math.min(100, used)}
                      status={used >= 100 ? 'exception' : 'normal'}
                      strokeColor={warn ? statusColours.amber.solid : statusColours.green.solid}
                      format={() => `${used}%`}
                    />
                    <Typography.Text>
                      {warn ? <WarningOutlined /> : <CheckCircleOutlined />}{' '}
                      {t('wa.cost.budget_line', {
                        used: formatInr(d.totals.costPaise, { showPaise: true }),
                        budget: formatInr(d.budget.budgetPaise),
                      })}
                    </Typography.Text>
                  </>
                )}
              </Card>
              <BranchCost data={d} />
              <Card size="small" title={t('wa.cost.by_template')}>
                <Table
                  size="small"
                  pagination={false}
                  rowKey={(r) => `${r.branchId}-${r.channel}-${r.category}-${r.templateCode}`}
                  dataSource={d.rows}
                  scroll={{ x: 'max-content' }}
                  locale={{ emptyText: t('wa.cost.none') }}
                  columns={[
                    {
                      title: t('wa.tpl.code'),
                      dataIndex: 'templateCode',
                      render: (v: string | null) => v ?? t('common.dash'),
                    },
                    { title: t('wa.log.channel'), dataIndex: 'channel' },
                    {
                      title: t('wa.tpl.category'),
                      dataIndex: 'category',
                      render: (v: string | null) => v ?? t('common.dash'),
                    },
                    { title: t('wa.cost.messages_col'), dataIndex: 'messages', align: 'right' },
                    {
                      title: t('wa.cost.amount'),
                      dataIndex: 'costPaise',
                      align: 'right',
                      render: (v: number) => formatInr(v, { showPaise: true }),
                    },
                  ]}
                />
              </Card>
            </Space>
          );
        }}
      </QueryState>
    </Space>
  );
}

function LogTab() {
  const { t } = useTranslation();
  const canRetry = usePermission('wa.reply');
  const branches = useBranchLookup();
  const [status, setStatus] = useState<string>();
  const [channel, setChannel] = useState<string>();
  const [branchId, setBranchId] = useState<string>();
  const query = useMessageLog({ status, channel, branchId });
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const retry = useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) => (await api.post(`/messages/${id}/retry`, {}, config)).data,
    invalidate: [waKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('wa.log.retried')),
  });
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div className="list-toolbar__filters">
        <Select
          allowClear
          value={status}
          onChange={setStatus}
          placeholder={t('wa.tpl.status')}
          aria-label={t('wa.tpl.status')}
          style={{ width: 160 }}
          options={['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED'].map((s) => ({
            value: s,
            label: t(`status.message_delivery.${s.toLowerCase()}`),
          }))}
        />
        <Select
          allowClear
          value={channel}
          onChange={setChannel}
          placeholder={t('wa.log.channel')}
          aria-label={t('wa.log.channel')}
          style={{ width: 140 }}
          options={['WHATSAPP', 'PUSH', 'SMS', 'EMAIL', 'INAPP'].map((s) => ({
            value: s,
            label: s,
          }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          value={branchId}
          onChange={setBranchId}
          placeholder={t('tasks.field.branch')}
          aria-label={t('tasks.field.branch')}
          style={{ width: 170 }}
          options={(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
        />
      </div>
      <QueryState
        query={{ ...query, data: query.data ? rows : undefined }}
        isEmpty={(d) => d.length === 0}
        empty={{ filtered: !!(status || channel || branchId), title: t('wa.log.empty') }}
      >
        {(data) => (
          <>
            <Table<MessageRow>
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={data}
              scroll={{ x: 'max-content' }}
              columns={[
                {
                  title: t('wa.log.when'),
                  dataIndex: 'createdAt',
                  render: (v: string) => formatDateTime(v),
                },
                {
                  title: t('wa.log.to'),
                  dataIndex: 'recipientAddress',
                  render: (v: string) => formatMobile(v),
                },
                { title: t('wa.log.channel'), dataIndex: 'channel' },
                {
                  title: t('wa.tpl.code'),
                  dataIndex: 'template',
                  render: (v: MessageRow['template']) => v?.code ?? t('common.dash'),
                },
                {
                  title: t('wa.tpl.status'),
                  dataIndex: 'status',
                  render: (v: string, r) => (
                    <Space direction="vertical" size={0}>
                      <StatusChip entity="message_delivery" status={v.toLowerCase() as 'queued'} />
                      {r.errorCode && (
                        <Typography.Text type="danger" style={{ fontSize: 12 }}>
                          {r.errorCode}
                        </Typography.Text>
                      )}
                    </Space>
                  ),
                },
                {
                  title: t('wa.cost.amount'),
                  dataIndex: 'costPaise',
                  align: 'right',
                  render: (v: number | null) =>
                    v === null ? t('common.dash') : formatInr(v, { showPaise: true }),
                },
                ...(canRetry
                  ? [
                      {
                        title: '',
                        key: 'retry',
                        render: (_: unknown, r: MessageRow) =>
                          r.status === 'FAILED' ? (
                            <Button
                              size="small"
                              loading={retry.isPending}
                              onClick={() => retry.mutate(r.id)}
                            >
                              {t('wa.log.retry')}
                            </Button>
                          ) : null,
                      },
                    ]
                  : []),
              ]}
            />
            {query.hasNextPage && (
              <Button onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage}>
                {t('wa.list.more')}
              </Button>
            )}
          </>
        )}
      </QueryState>
    </Space>
  );
}

/** W-COM-01 / W-COM-04: message delivery log and the monthly cost report. */
export default function MessageLogPage() {
  const { t } = useTranslation();
  return (
    <PageContainer title={t('wa.log.title')}>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message={t('wa.log.note')} />
      <Tabs
        items={[
          { key: 'cost', label: t('wa.log.tab_cost'), children: <CostTab /> },
          { key: 'log', label: t('wa.log.tab_log'), children: <LogTab /> },
        ]}
      />
    </PageContainer>
  );
}
