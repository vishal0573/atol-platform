import { WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import dayjs from 'dayjs';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { Alert, Card, Col, Row, Segmented, Space, Statistic, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatDateTime } from '@/lib/dates';
import { neutral, statusColours } from '@/theme';
import { useDigest, useScorecard, type ScorecardRow } from './api';
import { useDuration } from './bits';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const PERIODS = [7, 30, 90] as const;
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);

/** One measure, one hue: replies past the timer by owner, longest bar first, value on every bar (few owners). */
function OverdueChart({ rows, title }: { rows: ScorecardRow[]; title: string }) {
  const { t } = useTranslation();
  const data = useMemo(
    () =>
      [...rows]
        .filter((r) => r.overdue > 0)
        .sort((a, b) => a.overdue - b.overdue)
        .slice(-10),
    [rows],
  );
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 32, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'none' },
        confine: true,
        formatter: (raw: unknown) => {
          const r = data[(raw as { dataIndex: number }[])[0]?.dataIndex ?? 0];
          return r
            ? `<b>${r.name}</b><br/>${t('email.sla_page.overdue')}: ${formatIndianNumber(r.overdue)}<br/>${t('email.sla_page.unanswered')}: ${formatIndianNumber(r.unanswered)}`
            : '';
        },
      },
      xAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: neutral.grey600, fontSize: 12 },
        splitLine: { lineStyle: { color: neutral.grey100 } },
      },
      yAxis: {
        type: 'category',
        data: data.map((r) => r.name),
        axisLabel: { color: neutral.grey900, fontSize: 12, width: 120, overflow: 'truncate' },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          type: 'bar',
          name: title,
          barMaxWidth: 20,
          data: data.map((r) => r.overdue),
          itemStyle: { color: statusColours.red.solid, borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', color: neutral.grey900, fontSize: 12 },
        },
      ],
    }),
    [data, t, title],
  );
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      style={{ height: Math.max(120, data.length * 36 + 24), width: '100%' }}
      opts={{ renderer: 'canvas' }}
    />
  );
}

/** W-EML-05 / ATOL-508: who has emails waiting, and how fast each owner replies. */
export default function EmailSlaPage() {
  const { t } = useTranslation();
  const dur = useDuration();
  const canInbox = usePermission('email.inbox');
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const to = dayjs().format('YYYY-MM-DD');
  const from = dayjs().subtract(days, 'day').format('YYYY-MM-DD');
  const score = useScorecard(from, to);
  const digest = useDigest(canInbox);

  const columns: AdminColumn<ScorecardRow>[] = [
    { key: 'name', title: t('email.sla_page.owner'), card: 'title', render: (r) => r.name },
    {
      key: 'unanswered',
      title: t('email.sla_page.unanswered'),
      card: 'badge',
      align: 'right',
      render: (r) => (
        <Link to={`/email?owner=${r.employeeId}&status=NEW`}>
          {formatIndianNumber(r.unanswered)}
        </Link>
      ),
    },
    {
      key: 'overdue',
      title: t('email.sla_page.overdue'),
      align: 'right',
      render: (r) =>
        r.overdue > 0 ? (
          <Link to={`/email?owner=${r.employeeId}&overdue=true`}>
            <WarningOutlined style={{ color: statusColours.red.text }} />{' '}
            <b style={{ color: statusColours.red.text }}>{formatIndianNumber(r.overdue)}</b>
          </Link>
        ) : (
          formatIndianNumber(0)
        ),
    },
    {
      key: 'received',
      title: t('email.sla_page.received'),
      align: 'right',
      priority: 2,
      render: (r) => formatIndianNumber(r.received),
    },
    {
      key: 'within',
      title: t('email.sla_page.within_sla'),
      align: 'right',
      priority: 2,
      // the count sits beside the percentage so a small sample is visible (US-M18-11)
      render: (r) => {
        const p = pct(r.repliedWithinSla, r.replied);
        return p === null
          ? t('common.dash')
          : t('email.sla_page.pct_of', { pct: p, n: r.repliedWithinSla, total: r.replied });
      },
    },
    {
      key: 'median',
      title: t('email.sla_page.median'),
      align: 'right',
      priority: 2,
      render: (r) =>
        r.medianFirstReplyMin == null ? t('common.dash') : dur(r.medianFirstReplyMin),
    },
    {
      key: 'paused',
      title: t('email.sla_page.paused'),
      align: 'right',
      priority: 3,
      render: (r) => (r.pausedMin ? dur(r.pausedMin) : t('common.dash')),
    },
  ];

  return (
    <PageContainer
      title={t('email.sla_page.title')}
      subTitle={t('email.sla_page.subtitle')}
      extra={[
        <Segmented
          key="p"
          value={days}
          onChange={(v) => setDays(v as typeof days)}
          aria-label={t('email.sla_page.period')}
          options={PERIODS.map((d) => ({ value: d, label: t('email.sla_page.days', { n: d }) }))}
        />,
      ]}
    >
      <QueryState
        query={score}
        isEmpty={(d) => d.rows.length === 0}
        empty={{ title: t('email.sla_page.empty') }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(d) => {
          const sum = (k: keyof ScorecardRow) =>
            d.rows.reduce((a, r) => a + (typeof r[k] === 'number' ? (r[k] as number) : 0), 0);
          const replied = sum('replied');
          const within = sum('repliedWithinSla');
          const p = pct(within, replied);
          const tiles: {
            key: string;
            label: string;
            value: string;
            sub?: string;
            warn?: boolean;
          }[] = [
            {
              key: 'received',
              label: t('email.sla_page.received'),
              value: formatIndianNumber(sum('received')),
            },
            {
              key: 'within',
              label: t('email.sla_page.within_sla'),
              value: p === null ? t('common.dash') : `${p}%`,
              sub: t('email.sla_page.n_of', { n: within, total: replied }),
            },
            {
              key: 'unanswered',
              label: t('email.sla_page.unanswered'),
              value: formatIndianNumber(sum('unanswered')),
            },
            {
              key: 'overdue',
              label: t('email.sla_page.overdue'),
              value: formatIndianNumber(sum('overdue')),
              warn: sum('overdue') > 0,
            },
          ];
          return (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Row gutter={[16, 16]}>
                {tiles.map((k) => (
                  <Col key={k.key} xs={12} md={6}>
                    <Card size="small" data-testid={`sla-kpi-${k.key}`}>
                      <Statistic
                        title={
                          <>
                            {k.warn && (
                              <WarningOutlined style={{ color: statusColours.red.solid }} />
                            )}{' '}
                            {k.label}
                          </>
                        }
                        value={k.value}
                        valueStyle={{ fontWeight: 600 }}
                      />
                      {k.sub && <Typography.Text type="secondary">{k.sub}</Typography.Text>}
                    </Card>
                  </Col>
                ))}
              </Row>

              <Card size="small" title={t('email.sla_page.chart_title')}>
                {d.rows.some((r) => r.overdue > 0) ? (
                  <OverdueChart rows={d.rows} title={t('email.sla_page.chart_title')} />
                ) : (
                  <Typography.Text type="secondary">
                    {t('email.sla_page.none_overdue')}
                  </Typography.Text>
                )}
              </Card>

              <Card size="small" title={t('email.sla_page.table_title')}>
                <AdminTable<ScorecardRow>
                  query={{ ...score, data: { data: d.rows } }}
                  columns={columns}
                  rowKey={(r) => r.employeeId}
                  pageSize={50}
                  ariaLabel={t('email.sla_page.table_title')}
                />
                <Typography.Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
                  {t('email.sla_page.note', { from: formatDate(from), to: formatDate(to) })}
                </Typography.Paragraph>
              </Card>

              {canInbox && digest.data && digest.data.items.length > 0 && (
                <Card size="small" title={t('email.sla_page.waiting_title')}>
                  <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                    {digest.data.items.map((i) => (
                      <li key={i.id}>
                        <Link to={`/email/${i.id}`}>{i.subject}</Link>
                        {' · '}
                        {i.assignedTo?.name ?? t('email.unassigned')}
                        {i.slaDueAt ? ` · ${formatDateTime(i.slaDueAt)}` : ''}
                        {i.overdue ? ` · ${t('status.email_thread.reply_overdue')}` : ''}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {!canInbox && <Alert type="info" showIcon message={t('email.sla_page.no_inbox')} />}
              <Link to="/email?overdue=true">{t('email.sla_page.open_overdue')}</Link>
            </Space>
          );
        }}
      </QueryState>
    </PageContainer>
  );
}
