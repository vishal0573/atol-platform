import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Col, DatePicker, Flex, Row, Select, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { useZones } from '@/features/org/api';
import { ExportButton } from '@/features/registers/ExportButton';
import { BranchSelect } from '@/features/supply/ui';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDateTime, pickerDateFormat } from '@/lib/dates';
import { sequentialBlue } from '@/theme';
import { HBarChart } from '@/features/dashboards/charts/lazy';
import {
  SLA_LEVELS,
  downloadSlaReport,
  useSlaReport,
  type SlaFilters,
  type SlaGroup,
  type SlaItem,
} from './api';

const DAY = 'YYYY-MM-DD';
/** One colour per ladder level, one hue light to dark (magnitude of escalation); the legend and the table carry the names. */
const LEVEL_COLOURS = sequentialBlue.slice(1);

/** Dates in the URL are IST calendar days; the API takes instants (end of the last day is exclusive). */
export function filtersFromUrl(v: Record<string, string>): SlaFilters {
  const to = dayjs(v['to'] || undefined);
  const from = v['from'] ? dayjs(v['from']) : to.subtract(29, 'day');
  const level = Number(v['level']);
  return {
    from: from.startOf('day').toISOString(),
    to: to.add(1, 'day').startOf('day').toISOString(),
    zoneId: v['zoneId'] || undefined,
    branchId: v['branchId'] || undefined,
    level: SLA_LEVELS.includes(level as 1) ? level : undefined,
  };
}

function Tile({
  id,
  label,
  value,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card size="small" data-testid={`sla-tile-${id}`} style={{ height: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      <div style={{ fontSize: 32, lineHeight: '40px', fontWeight: 700 }}>{value}</div>
      {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
    </Card>
  );
}

/** SLA breach report (US-M07-11): fired ladder levels per branch and level, with the latest breaches and an Excel export. */
export default function SlaReportPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const filters = useMemo(() => filtersFromUrl(url.values), [url.values]);
  const query = useSlaReport(filters);
  const zones = useZones({ pageSize: 100 });
  const range: [dayjs.Dayjs, dayjs.Dayjs] = [
    dayjs(filters.from),
    dayjs(filters.to).subtract(1, 'day'),
  ];
  const min = (n: number) => t('sla.minutes', { n: formatIndianNumber(n) });

  const groupCols: AdminColumn<SlaGroup>[] = [
    { key: 'branch', title: t('sla.col.branch'), card: 'title', render: (g) => g.branchName },
    { key: 'level', title: t('sla.col.level'), render: (g) => t('sla.level', { n: g.level }) },
    {
      key: 'count',
      title: t('sla.col.count'),
      align: 'right',
      render: (g) => formatIndianNumber(g.count),
    },
    {
      key: 'avg',
      title: t('sla.col.avg_delay'),
      align: 'right',
      render: (g) => min(g.avgDelayMin),
    },
    {
      key: 'paused',
      title: t('sla.col.paused'),
      align: 'right',
      priority: 2,
      render: (g) => min(g.pausedMin),
    },
  ];
  const itemCols: AdminColumn<SlaItem>[] = [
    {
      key: 'task',
      title: t('sla.col.task'),
      card: 'title',
      render: (i) => (
        <Link to={`/tasks/${i.taskId}`}>
          {t(`tasks.type.${i.taskType}`, { defaultValue: i.taskType })}
        </Link>
      ),
    },
    { key: 'fired', title: t('sla.col.fired_at'), render: (i) => formatDateTime(i.firedAt) },
    { key: 'level', title: t('sla.col.level'), render: (i) => t('sla.level', { n: i.level }) },
    {
      key: 'reason',
      title: t('sla.col.reason'),
      priority: 2,
      render: (i) => t(`tasks.reason.${i.reason}`, { defaultValue: i.reason }),
    },
    { key: 'delay', title: t('sla.col.delay'), align: 'right', render: (i) => min(i.delayMin) },
  ];

  return (
    <PageContainer title={t('sla.title')} content={t('sla.intro')}>
      <ListToolbar
        action={
          <ExportButton
            formats={['xlsx']}
            run={(_f, onProgress) => downloadSlaReport(filters, onProgress)}
            disabled={query.isPending || query.isError}
          />
        }
      >
        <DatePicker.RangePicker
          allowClear={false}
          format={pickerDateFormat}
          aria-label={t('sla.filter.period')}
          value={range}
          onChange={(r) =>
            r?.[0] && r[1] && url.set({ from: r[0].format(DAY), to: r[1].format(DAY) })
          }
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ width: 180 }}
          aria-label={t('sla.filter.zone')}
          placeholder={t('sla.filter.all_zones')}
          value={filters.zoneId}
          loading={zones.isPending}
          options={(zones.data?.data ?? []).map((z) => ({ value: z.id, label: z.name }))}
          onChange={(v) => url.set({ zoneId: v })}
        />
        <div style={{ width: 200 }}>
          <BranchSelect
            value={filters.branchId}
            onChange={(v) => url.set({ branchId: v })}
            placeholder={t('sla.filter.all_branches')}
            ariaLabel={t('sla.filter.branch')}
          />
        </div>
        <Select
          allowClear
          style={{ width: 170 }}
          aria-label={t('sla.filter.level')}
          placeholder={t('sla.filter.all_levels')}
          value={filters.level}
          options={SLA_LEVELS.map((n) => ({ value: n, label: t('sla.level', { n }) }))}
          onChange={(v) => url.set({ level: v })}
        />
      </ListToolbar>

      <QueryState
        query={query}
        isEmpty={(r) => r.totals.count === 0}
        empty={{
          title: t('sla.empty.title'),
          action: <Typography.Text type="secondary">{t('sla.empty.body')}</Typography.Text>,
        }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(r) => {
          const worst = r.data.reduce((a, g) => Math.max(a, g.avgDelayMin), 0);
          const top = r.data.reduce((a, g) => Math.max(a, g.level), 0);
          const branches = [...new Map(r.data.map((g) => [g.branchId, g.branchName]))];
          const countAt = (branchId: string, level: number) =>
            r.data.find((g) => g.branchId === branchId && g.level === level)?.count ?? 0;
          const labels = branches.map(([, name]) => name);
          return (
            <Flex vertical gap={16}>
              {r.scope === 'OWN' && <Alert type="info" showIcon message={t('sla.own_only')} />}
              <Row gutter={[16, 16]}>
                <Col xs={12} md={6}>
                  <Tile
                    id="count"
                    label={t('sla.kpi.count')}
                    value={formatIndianNumber(r.totals.count)}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Tile
                    id="branches"
                    label={t('sla.kpi.branches')}
                    value={formatIndianNumber(r.totals.branches)}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Tile
                    id="worst"
                    label={t('sla.kpi.worst_delay')}
                    value={min(worst)}
                    hint={t('sla.kpi.worst_hint')}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Tile
                    id="top"
                    label={t('sla.kpi.top_level')}
                    value={top ? t('sla.level', { n: top }) : '\u2014'}
                  />
                </Col>
              </Row>

              <Card size="small" title={t('sla.chart.title')}>
                <HBarChart
                  stacked
                  labels={labels}
                  series={SLA_LEVELS.map((lv, i) => ({
                    name: t('sla.level', { n: lv }),
                    colour: LEVEL_COLOURS[i] as string,
                    values: branches.map(([id]) => countAt(id, lv)),
                  }))}
                  tooltip={(idx) => {
                    const id = branches[idx]?.[0] ?? '';
                    return [
                      `<strong>${labels[idx] ?? ''}</strong>`,
                      ...SLA_LEVELS.map((lv) => `${t('sla.level', { n: lv })}: ${countAt(id, lv)}`),
                    ].join('<br/>');
                  }}
                />
              </Card>

              <Typography.Title level={5} style={{ margin: 0 }}>
                {t('sla.table.groups')}
              </Typography.Title>
              <AdminTable
                query={{ ...query, data: { data: r.data } }}
                columns={groupCols}
                rowKey={(g) => `${g.branchId}:${g.level}`}
                pageSize={100}
                ariaLabel={t('sla.table.groups')}
              />
              <Typography.Title level={5} style={{ margin: 0 }}>
                {t('sla.table.items')} <Tag>{r.items.length}</Tag>
              </Typography.Title>
              <Typography.Text type="secondary">
                {t('sla.period', {
                  from: formatDateTime(r.period.from),
                  to: formatDateTime(r.period.to),
                })}
              </Typography.Text>
              <AdminTable
                query={{ ...query, data: { data: r.items } }}
                columns={itemCols}
                rowKey={(i) => i.escalationId}
                pageSize={100}
                ariaLabel={t('sla.table.items')}
              />
            </Flex>
          );
        }}
      </QueryState>
    </PageContainer>
  );
}
