import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Card,
  Flex,
  Pagination,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { EmptyState } from '@/components/EmptyState';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { BenchTile, SampleNote, signedPct } from '@/features/quotes/ui';
import { RouteSelect, VehicleTypeSelect } from '@/features/supply/ui';
import { useBp } from '@/hooks/useBp';
import { formatDate, formatMonthYear } from '@/lib/dates';
import { statusColours } from '@/theme';
import {
  VEHICLE_SOURCES,
  useBenchmark,
  useRateHistory,
  type Benchmark,
  type RateFilters,
  type RateHistoryRow,
  type VehicleSource,
} from './api';
import { FEW_TRIPS, TrendChart, compactInr, type MonthPoint } from './TrendChart';

const routeText = (r: RateHistoryRow['route']) => `${r.origin.name} → ${r.destination.name}`;
const sourceTag = (s: VehicleSource) => <SourceTag source={s === 'OWN' ? 'OWN_FLEET' : s} />;

/** Months of rate history behind the trend chart. */
const CHART_MONTHS = 12;

function monthly(rows: RateHistoryRow[], lang: 'en' | 'hi'): MonthPoint[] {
  const by = new Map<string, number[]>();
  rows.forEach((r) => {
    const k = dayjs(r.placedAt).format('YYYY-MM');
    by.set(k, [...(by.get(k) ?? []), r.ratePaise]);
  });
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rates]) => ({
      month,
      label: formatMonthYear(month, lang),
      avgPaise: Math.round(rates.reduce((s, x) => s + x, 0) / rates.length),
      n: rates.length,
    }));
}

function BenchmarkTiles({ b }: { b: Benchmark }) {
  const { t } = useTranslation();
  if (b.empty)
    return (
      <Alert type="info" showIcon message={t('rates.bench.empty')} data-testid="bench-empty" />
    );
  const periods = [
    ['m1', b.m1],
    ['m3', b.m3],
    ['m6', b.m6],
    ['m12', b.m12],
  ] as const;
  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <div className="bench-tiles" data-testid="bench-tiles">
        <BenchTile
          testId="tile-last"
          label={t('rates.bench.last')}
          paise={b.last?.ratePaise}
          sub={
            b.last && (
              <>
                {formatDate(b.last.placedAt)}
                {b.last.old && (
                  <Tag
                    style={{
                      marginInlineStart: 4,
                      background: statusColours.amber.tint,
                      borderColor: statusColours.amber.solid,
                      color: statusColours.amber.text,
                    }}
                  >
                    {t('rates.bench.old')}
                  </Tag>
                )}
              </>
            )
          }
        />
        <BenchTile
          testId="tile-mtd"
          label={t('rates.bench.mtd')}
          paise={b.mtd?.avgPaise}
          sub={
            b.mtd ? (
              <Space size={4} wrap>
                <SampleNote n={b.mtd.n} low={b.mtd.lowSample} />
                {b.mtdVsPreviousMonthPct !== null && (
                  <Typography.Text type="secondary">
                    {t('rates.bench.vs_prev', { pct: signedPct(b.mtdVsPreviousMonthPct) })}
                  </Typography.Text>
                )}
              </Space>
            ) : (
              <Typography.Text type="secondary">{t('rates.bench.no_mtd')}</Typography.Text>
            )
          }
        />
        {periods.map(([k, p]) => (
          <BenchTile
            key={k}
            testId={`tile-${k}`}
            label={t(`rates.bench.${k}`)}
            paise={p?.avgPaise}
            sub={p ? <SampleNote n={p.n} low={p.lowSample} /> : t('rates.bench.no_data')}
          />
        ))}
        <BenchTile
          label={t('rates.bench.min')}
          paise={b.m12?.minPaise}
          sub={t('rates.bench.within_12')}
        />
        <BenchTile
          label={t('rates.bench.median')}
          paise={b.m12?.medianPaise}
          sub={t('rates.bench.within_12')}
        />
        <BenchTile
          label={t('rates.bench.max')}
          paise={b.m12?.maxPaise}
          sub={t('rates.bench.within_12')}
        />
        <BenchTile
          label={t('rates.bench.last_year')}
          paise={b.sameMonthLastYear?.avgPaise}
          sub={
            b.sameMonthLastYear ? (
              <SampleNote n={b.sameMonthLastYear.n} low={b.sameMonthLastYear.lowSample} />
            ) : (
              t('rates.bench.no_data')
            )
          }
        />
      </div>
      <SampleNote n={b.sampleSize} low={b.lowSample} />
    </Space>
  );
}

function Trend({ rows }: { rows: RateHistoryRow[] }) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const points = useMemo(
    () => monthly(rows, i18n.language === 'hi' ? 'hi' : 'en'),
    [rows, i18n.language],
  );
  if (points.length === 0) return <EmptyState title={t('rates.chart.empty')} />;
  const first = points[0] as MonthPoint;
  const lastP = points[points.length - 1] as MonthPoint;
  const change = first.avgPaise ? ((lastP.avgPaise - first.avgPaise) / first.avgPaise) * 100 : 0;
  const summary =
    points.length > 1
      ? t('rates.chart.summary', {
          from: first.label,
          to: lastP.label,
          a: compactInr(first.avgPaise, t),
          b: compactInr(lastP.avgPaise, t),
          pct: signedPct(change),
        })
      : t('rates.chart.summary_one', { month: first.label, a: compactInr(first.avgPaise, t) });
  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Typography.Text strong>{t('rates.chart.title')}</Typography.Text>
        <Segmented
          size="small"
          value={view}
          onChange={(v) => setView(v as 'chart' | 'table')}
          options={[
            { value: 'chart', label: t('rates.chart.view_chart') },
            { value: 'table', label: t('rates.chart.view_table') },
          ]}
        />
      </Flex>
      <Typography.Text type="secondary" data-testid="trend-summary">
        {summary}
      </Typography.Text>
      {view === 'chart' ? (
        <div role="img" aria-label={summary}>
          <TrendChart points={points} title={t('rates.chart.series')} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t('rates.chart.hollow_note', { n: FEW_TRIPS })}
          </Typography.Text>
        </div>
      ) : (
        <Table<MonthPoint>
          size="small"
          rowKey="month"
          pagination={false}
          dataSource={points}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('rates.chart.month'), dataIndex: 'label' },
            {
              title: t('rates.chart.avg'),
              align: 'right',
              render: (_v, p) => <RateCell paise={p.avgPaise} />,
            },
            {
              title: t('rates.chart.trips'),
              dataIndex: 'n',
              align: 'right',
              render: (n: number) => (
                <Space size={4}>
                  {formatIndianNumber(n)}
                  {n < FEW_TRIPS && <Tag>{t('rates.chart.few_trips')}</Tag>}
                </Space>
              ),
            },
          ]}
        />
      )}
    </Space>
  );
}

/** W-RTE-01: route and vehicle type -> benchmark tiles, monthly trend and the completed placements behind them. */
export default function RatesPage() {
  const { t } = useTranslation();
  const bp = useBp();
  const [sp, setSp] = useSearchParams();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const filters: RateFilters = {
    routeId: sp.get('routeId') || undefined,
    vehicleTypeId: sp.get('vehicleTypeId') || undefined,
    sourceVehicle: (sp.get('source') as VehicleSource | null) || undefined,
    includeInternal: sp.get('internal') === '1' || undefined,
  };
  const set = (k: string, v: string | undefined) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
    setPage(1);
  };
  const both = !!filters.routeId && !!filters.vehicleTypeId;
  const bench = useBenchmark(filters);
  const since = useMemo(
    () => dayjs().subtract(CHART_MONTHS, 'month').startOf('month').toISOString(),
    [],
  );
  const chartRows = useRateHistory(
    { ...filters, sourceVehicle: undefined },
    { page: 1, pageSize: 100, from: since },
    both,
  );
  const list = useRateHistory(filters, { page, pageSize });

  return (
    <PageContainer title={t('rates.title')} content={t('rates.intro')}>
      <ListToolbar>
        <div style={{ minWidth: 240, flex: '1 1 240px' }}>
          <RouteSelect
            value={filters.routeId}
            onChange={(v) => set('routeId', v as string | undefined)}
            placeholder={t('rates.filter.route')}
          />
        </div>
        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <VehicleTypeSelect
            value={filters.vehicleTypeId}
            onChange={(v) => set('vehicleTypeId', v as string | undefined)}
            placeholder={t('rates.filter.vehicle_type')}
          />
        </div>
        <Select
          allowClear
          value={filters.sourceVehicle}
          onChange={(v) => set('source', v)}
          placeholder={t('rates.filter.source')}
          aria-label={t('rates.filter.source')}
          style={{ width: 190, maxWidth: '100%' }}
          options={VEHICLE_SOURCES.map((s) => ({ value: s, label: t(`rates.source.${s}`) }))}
        />
        <Space size={6}>
          <Switch
            size="small"
            checked={!!filters.includeInternal}
            onChange={(c) => set('internal', c ? '1' : undefined)}
            aria-label={t('rates.filter.internal')}
          />
          <span>{t('rates.filter.internal')}</span>
        </Space>
      </ListToolbar>

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {!both ? (
          <Alert type="info" showIcon message={t('rates.pick_both')} data-testid="pick-both" />
        ) : (
          <>
            <Card size="small" title={t('rates.bench.title')}>
              <QueryState query={bench} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
                {(b) => <BenchmarkTiles b={b} />}
              </QueryState>
            </Card>
            <Card size="small">
              <QueryState query={chartRows} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
                {(d) => <Trend rows={d.data} />}
              </QueryState>
            </Card>
          </>
        )}

        <Card size="small" title={t('rates.history.title')}>
          <QueryState
            query={list}
            skeleton={{ variant: 'list' }}
            isEmpty={(d) => d.data.length === 0}
            empty={{ title: t('rates.history.empty') }}
          >
            {(d) =>
              bp === 'xs' ? (
                <Flex vertical gap={8} data-testid="rate-cards">
                  {d.data.map((r) => (
                    <Card size="small" key={r.id}>
                      <Flex justify="space-between" gap={8}>
                        <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                          {routeText(r.route)}
                        </Typography.Text>
                        <RateCell paise={r.ratePaise} strong />
                      </Flex>
                      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                        {[r.vehicleType.name, formatDate(r.placedAt), r.vendor?.firm ?? '']
                          .filter(Boolean)
                          .join(' · ')}
                      </Typography.Text>
                      <div style={{ marginTop: 4 }}>{sourceTag(r.sourceVehicle)}</div>
                    </Card>
                  ))}
                  <Pagination
                    simple
                    align="center"
                    current={page}
                    pageSize={pageSize}
                    total={d.meta.total}
                    showSizeChanger={false}
                    onChange={setPage}
                  />
                </Flex>
              ) : (
                <Table<RateHistoryRow>
                  size="small"
                  rowKey="id"
                  dataSource={d.data}
                  scroll={{ x: 'max-content' }}
                  loading={list.isFetching}
                  pagination={{
                    current: page,
                    pageSize,
                    total: d.meta.total,
                    showSizeChanger: false,
                    onChange: (p, s) => {
                      setPage(p);
                      setPageSize(s);
                    },
                  }}
                  columns={[
                    { title: t('rates.col.date'), render: (_v, r) => formatDate(r.placedAt) },
                    { title: t('rates.col.route'), render: (_v, r) => routeText(r.route) },
                    { title: t('rates.col.vehicle'), render: (_v, r) => r.vehicleType.name },
                    {
                      title: t('rates.col.vendor'),
                      render: (_v, r) => r.vendor?.firm ?? t('common.dash'),
                    },
                    { title: t('rates.col.source'), render: (_v, r) => sourceTag(r.sourceVehicle) },
                    {
                      title: t('rates.col.rate'),
                      align: 'right',
                      render: (_v, r) => <RateCell paise={r.ratePaise} strong />,
                    },
                    {
                      title: t('rates.col.placement'),
                      render: (_v, r) =>
                        r.placement ? (
                          <Link to={`/placements/${r.placement.id}`}>{r.placement.number}</Link>
                        ) : (
                          t('common.dash')
                        ),
                    },
                  ]}
                />
              )
            }
          </QueryState>
        </Card>
      </Space>
    </PageContainer>
  );
}
