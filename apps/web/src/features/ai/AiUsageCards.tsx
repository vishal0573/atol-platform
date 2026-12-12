import { Card, Col, Progress, Row, Space, Statistic, Table, Typography } from 'antd';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatInr, formatIndianNumber } from '@atol/shared';
import { formatDate, formatMonthYear } from '@/lib/dates';
import { brand, neutral, statusColours } from '@/theme';
import { type AiUsage } from './api';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);
export function BudgetMeter({ u, alert }: { u: AiUsage; alert: number }) {
  const { t } = useTranslation();
  const over = u.percent >= 100;
  const warn = u.percent >= alert;
  const colour = over ? statusColours.red.solid : warn ? statusColours.amber.solid : brand.blue;
  return (
    <div data-testid="budget-meter">
      <Progress
        percent={Math.min(100, Math.round(u.percent))}
        strokeColor={colour}
        format={() => `${u.percent}%`}
        aria-label={t('ai.usage.meter')}
      />
      <Typography.Text strong style={{ color: over ? statusColours.red.text : undefined }}>
        {over
          ? t('ai.usage.exhausted')
          : warn
            ? t('ai.usage.near_limit', { pct: alert })
            : t('ai.usage.within')}
      </Typography.Text>
    </div>
  );
}

export function DailyChart({ u }: { u: AiUsage }) {
  const { t } = useTranslation();
  const days = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of u.daily) m.set(r.date, (m.get(r.date) ?? 0) + r.costPaise);
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [u.daily]);
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'none' },
        formatter: (raw: unknown) => {
          const i = (raw as { dataIndex: number }[])[0]?.dataIndex ?? 0;
          const d = days[i];
          return d ? `<b>${formatDate(d[0])}</b><br/>${formatInr(d[1])}` : '';
        },
      },
      xAxis: {
        type: 'category',
        data: days.map(([d]) => d.slice(8)),
        axisLabel: { color: neutral.grey600, fontSize: 12, hideOverlap: true },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: neutral.grey300 } },
      },
      yAxis: {
        type: 'value',
        minInterval: 100,
        axisLabel: { color: neutral.grey600, fontSize: 12, formatter: (v: number) => formatInr(v) },
        splitLine: { lineStyle: { color: neutral.grey100 } },
      },
      series: [
        {
          type: 'bar',
          name: t('ai.usage.daily_title'),
          barMaxWidth: 16,
          data: days.map(([, c]) => c),
          itemStyle: { color: brand.blue, borderRadius: [4, 4, 0, 0] },
        },
      ],
    }),
    [days, t],
  );
  if (!days.length)
    return <Typography.Text type="secondary">{t('ai.usage.no_spend')}</Typography.Text>;
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      style={{ height: 220, width: '100%' }}
    />
  );
}

export function UsageCard({ u, alert }: { u: AiUsage; alert: number }) {
  const { t } = useTranslation();
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small" title={t('ai.usage.title', { month: formatMonthYear(u.month) })}>
        <Row gutter={[16, 16]}>
          <Col xs={12} md={8}>
            <Statistic
              title={t('ai.usage.spent')}
              value={formatInr(u.spentPaise)}
              data-testid="usage-spent"
            />
          </Col>
          <Col xs={12} md={8}>
            <Statistic title={t('ai.usage.cap')} value={formatInr(u.budgetPaise)} />
          </Col>
          <Col xs={24} md={8}>
            <Statistic
              title={t('ai.usage.left')}
              value={formatInr(Math.max(0, u.budgetPaise - u.spentPaise))}
            />
          </Col>
        </Row>
        <div style={{ marginTop: 12 }}>
          <BudgetMeter u={u} alert={alert} />
        </div>
      </Card>
      <Card size="small" title={t('ai.usage.daily_title')}>
        <DailyChart u={u} />
      </Card>
      <Card size="small" title={t('ai.usage.by_feature')}>
        <Table
          size="small"
          rowKey="feature"
          pagination={false}
          scroll={{ x: 'max-content' }}
          dataSource={u.byFeature}
          locale={{ emptyText: t('ai.usage.no_spend') }}
          columns={[
            {
              title: t('ai.usage.feature'),
              dataIndex: 'feature',
              render: (f: string) => t(`ai.feature.${f.replace('.', '_')}`, { defaultValue: f }),
            },
            {
              title: t('ai.usage.calls'),
              dataIndex: 'calls',
              align: 'right',
              render: (n: number) => formatIndianNumber(n),
            },
            {
              title: t('ai.usage.cost'),
              dataIndex: 'costPaise',
              align: 'right',
              render: (n: number) => formatInr(n),
            },
            {
              title: t('ai.outcome.accepted'),
              key: 'a',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['ACCEPTED'] ?? 0),
            },
            {
              title: t('ai.outcome.edited'),
              key: 'e',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['EDITED'] ?? 0),
            },
            {
              title: t('ai.outcome.rejected'),
              key: 'r',
              align: 'right',
              render: (_: unknown, r) => formatIndianNumber(r.outcomes['REJECTED'] ?? 0),
            },
          ]}
        />
      </Card>
    </Space>
  );
}
