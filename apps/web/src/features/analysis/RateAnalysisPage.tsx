import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Flex, Select, Table, Tabs, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Forbidden } from '@/components/Forbidden';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { HBarChart, TrendLine } from '@/features/dashboards/charts/lazy';
import { BranchSelect, RouteSelect, VehicleTypeSelect } from '@/features/supply/ui';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate, formatMonthYear } from '@/lib/dates';
import { compactInr, fullInr } from '@/lib/money';
import { seriesBlue, statusColours } from '@/theme';
import {
  SUMMARY_BY,
  useExceptions,
  useSeasonal,
  useSummary,
  type AnalysisFilters,
  type ExceptionRow,
  type SummaryBy,
  type SummaryRow,
} from './api';
import { SeasonalChart } from './charts/lazy';

const SIGMAS = [1.5, 2, 2.5, 3];
const monthName = (m: number) => dayjs().month(m).locale('en').format('MMM');

function Filters({
  f,
  set,
  showBranch,
  children,
}: {
  f: AnalysisFilters;
  set: (p: Record<string, string | undefined>) => void;
  showBranch?: boolean;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ListToolbar>
      <div style={{ width: 260 }}>
        <RouteSelect
          value={f.routeId}
          onChange={(v) => set({ routeId: v as string | undefined })}
          ariaLabel={t('analysis.filter.route')}
          placeholder={t('analysis.filter.all_routes')}
        />
      </div>
      <div style={{ width: 200 }}>
        <VehicleTypeSelect
          value={f.vehicleTypeId}
          onChange={(v) => set({ vehicleTypeId: v as string | undefined })}
          ariaLabel={t('analysis.filter.vehicle_type')}
          placeholder={t('analysis.filter.all_vehicle_types')}
        />
      </div>
      {showBranch && (
        <div style={{ width: 200 }}>
          <BranchSelect
            value={f.branchId}
            onChange={(v) => set({ branchId: v })}
            ariaLabel={t('analysis.filter.branch')}
            placeholder={t('analysis.filter.all_branches')}
          />
        </div>
      )}
      {children}
    </ListToolbar>
  );
}

type SetFn = (p: Record<string, string | undefined>) => void;

function SeasonalTab({ f, set, years }: { f: AnalysisFilters; set: SetFn; years: number }) {
  const { t } = useTranslation();
  const q = useSeasonal({ ...f, years });
  const thisYear = dayjs().year();
  const monthLabels = useMemo(() => Array.from({ length: 12 }, (_, i) => monthName(i)), []);
  const yearsShown = useMemo(
    () =>
      [...new Set((q.data?.seasonal ?? []).flatMap((m) => m.years.map((y) => y.year)))].sort(
        (a, b) => a - b,
      ),
    [q.data],
  );
  const series = useMemo(
    () =>
      yearsShown.map((year) => ({
        year,
        values: (q.data?.seasonal ?? []).map(
          (m) => m.years.find((y) => y.year === year)?.avgPaise ?? null,
        ),
        ns: (q.data?.seasonal ?? []).map((m) => m.years.find((y) => y.year === year)?.n ?? 0),
      })),
    [q.data, yearsShown],
  );
  const format = useCallback((v: number) => compactInr(v, t), [t]);
  const tip = useCallback(
    (i: number) => {
      const m = q.data?.seasonal[i];
      if (!m) return '';
      const rows = m.years
        .map((y) => `${y.year}: ${fullInr(y.avgPaise)} (${t('analysis.trips', { n: y.n })})`)
        .join('<br/>');
      const idx = m.index === null ? '' : `<br/>${t('analysis.index')}: ${m.index}`;
      return `<b>${monthLabels[i]}</b><br/>${rows}${idx}`;
    },
    [q.data, monthLabels, t],
  );
  const points = (q.data?.months ?? []).map((m) => ({
    label: formatMonthYear(m.month),
    value: m.avgPaise,
    hollow: m.n < 5,
    tip: `<b>${formatMonthYear(m.month)}</b><br/>${fullInr(m.avgPaise)}<br/>${t('analysis.trips', { n: m.n })}`,
  }));
  return (
    <>
      <Filters f={f} set={set} showBranch>
        <Select
          value={years}
          style={{ width: 170 }}
          aria-label={t('analysis.filter.years')}
          onChange={(v) => set({ years: v === 2 ? undefined : String(v) })}
          options={[1, 2, 3].map((n) => ({ value: n, label: t('analysis.years', { count: n }) }))}
        />
      </Filters>
      <QueryState
        query={q}
        skeleton={{ variant: 'detail' }}
        isEmpty={(d) => d.months.length === 0}
        empty={{ title: t('analysis.empty.seasonal') }}
      >
        {(d) => {
          const peak = [...d.seasonal]
            .filter((m) => m.index !== null)
            .sort((a, b) => (b.index ?? 0) - (a.index ?? 0));
          return (
            <Flex vertical gap={16}>
              <ChartCard
                title={t('analysis.seasonal.title')}
                testId="seasonal-chart"
                summary={t('analysis.seasonal.summary', {
                  high: peak[0] ? monthLabels[peak[0].month - 1] : '\u2014',
                  low: peak.length
                    ? monthLabels[(peak[peak.length - 1]?.month ?? 1) - 1]
                    : '\u2014',
                })}
                note={t('analysis.seasonal.note')}
                chart={
                  <SeasonalChart
                    months={monthLabels}
                    series={series}
                    format={format}
                    yTitle={t('analysis.y_title')}
                    currentYear={thisYear}
                    tip={tip}
                  />
                }
                table={
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="month"
                    dataSource={d.seasonal}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      { title: t('analysis.col.month'), render: (_v, r) => monthName(r.month - 1) },
                      ...yearsShown.map((y) => ({
                        title: String(y),
                        align: 'right' as const,
                        render: (_v: unknown, r: (typeof d.seasonal)[number]) => {
                          const c = r.years.find((x) => x.year === y);
                          return c ? fullInr(c.avgPaise) : '\u2014';
                        },
                      })),
                      {
                        title: t('analysis.col.trips'),
                        align: 'right' as const,
                        render: (_v, r) => formatIndianNumber(r.n),
                      },
                      {
                        title: t('analysis.index'),
                        align: 'right' as const,
                        render: (_v, r) => (r.index === null ? '\u2014' : r.index),
                      },
                    ]}
                  />
                }
              />
              <ChartCard
                title={t('analysis.monthly.title')}
                testId="monthly-chart"
                summary={t('analysis.monthly.summary', { n: points.length })}
                chart={<TrendLine points={points} format={format} yTitle={t('analysis.y_title')} />}
                table={
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="month"
                    dataSource={[...d.months].reverse()}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      {
                        title: t('analysis.col.month'),
                        render: (_v, r) => formatMonthYear(r.month),
                      },
                      {
                        title: t('analysis.col.avg'),
                        align: 'right',
                        render: (_v, r) => fullInr(r.avgPaise),
                      },
                      {
                        title: t('analysis.col.min'),
                        align: 'right',
                        render: (_v, r) => fullInr(r.minPaise),
                      },
                      {
                        title: t('analysis.col.max'),
                        align: 'right',
                        render: (_v, r) => fullInr(r.maxPaise),
                      },
                      {
                        title: t('analysis.col.trips'),
                        align: 'right',
                        render: (_v, r) => formatIndianNumber(r.n),
                      },
                    ]}
                  />
                }
              />
            </Flex>
          );
        }}
      </QueryState>
    </>
  );
}

function RegionalTab({ f, set, by }: { f: AnalysisFilters; set: SetFn; by: SummaryBy }) {
  const { t } = useTranslation();
  const q = useSummary({ ...f, by });
  const format = useCallback((v: number) => compactInr(v, t), [t]);
  return (
    <>
      <Filters f={f} set={set} showBranch={by !== 'branch'}>
        <Select
          value={by}
          style={{ width: 190 }}
          aria-label={t('analysis.filter.by')}
          onChange={(v) => set({ by: v === 'region' ? undefined : v })}
          options={SUMMARY_BY.map((b) => ({ value: b, label: t(`analysis.by.${b}`) }))}
        />
      </Filters>
      <QueryState
        query={q}
        skeleton={{ variant: 'detail' }}
        isEmpty={(d) => d.data.length === 0}
        empty={{ title: t('analysis.empty.regional') }}
      >
        {(d) => {
          const rows = [...d.data].sort((a, b) => b.avgPaise - a.avgPaise).slice(0, 15);
          const name = (r: SummaryRow) => r.label ?? r.key;
          return (
            <ChartCard
              title={t('analysis.regional.title', { by: t(`analysis.by.${by}`) })}
              testId="regional-chart"
              summary={t('analysis.regional.summary', {
                n: d.data.length,
                top: rows[0] ? name(rows[0]) : '\u2014',
                avg: rows[0] ? fullInr(rows[0].avgPaise) : '\u2014',
              })}
              note={t('analysis.regional.note', {
                from: formatDate(d.period.from),
                to: formatDate(d.period.to),
              })}
              chart={
                <HBarChart
                  labels={rows.map(name)}
                  series={[
                    {
                      name: t('analysis.col.avg'),
                      colour: seriesBlue,
                      values: rows.map((r) => r.avgPaise),
                    },
                  ]}
                  axisFormatter={format}
                  valueLabel={(v) => compactInr(v, t)}
                  tooltip={(i) => {
                    const r = rows[i];
                    return r
                      ? `<b>${name(r)}</b><br/>${t('analysis.col.avg')}: ${fullInr(r.avgPaise)}<br/>${t('analysis.col.median')}: ${fullInr(r.medianPaise)}<br/>${t('analysis.col.min')}: ${fullInr(r.minPaise)}<br/>${t('analysis.col.max')}: ${fullInr(r.maxPaise)}<br/>${t('analysis.trips', { n: r.n })}`
                      : '';
                  }}
                />
              }
              table={
                <Table<SummaryRow>
                  size="small"
                  pagination={false}
                  rowKey="key"
                  dataSource={d.data}
                  scroll={{ x: 'max-content' }}
                  columns={[
                    { title: t(`analysis.by.${by}`), render: (_v, r) => name(r) },
                    {
                      title: t('analysis.col.avg'),
                      align: 'right',
                      render: (_v, r) => fullInr(r.avgPaise),
                    },
                    {
                      title: t('analysis.col.median'),
                      align: 'right',
                      render: (_v, r) => fullInr(r.medianPaise),
                    },
                    {
                      title: t('analysis.col.min'),
                      align: 'right',
                      render: (_v, r) => fullInr(r.minPaise),
                    },
                    {
                      title: t('analysis.col.max'),
                      align: 'right',
                      render: (_v, r) => fullInr(r.maxPaise),
                    },
                    {
                      title: t('analysis.col.spread'),
                      align: 'right',
                      render: (_v, r) => fullInr(r.stdPaise),
                    },
                    {
                      title: t('analysis.col.trips'),
                      align: 'right',
                      render: (_v, r) => formatIndianNumber(r.n),
                    },
                  ]}
                />
              }
            />
          );
        }}
      </QueryState>
    </>
  );
}

function ExceptionsTab({
  f,
  set,
  sigma,
  page,
}: {
  f: AnalysisFilters;
  set: SetFn;
  sigma: number;
  page: number;
}) {
  const { t } = useTranslation();
  const q = useExceptions({ ...f, sigma, page, pageSize: 25 });
  const cols: AdminColumn<ExceptionRow>[] = [
    {
      key: 'route',
      title: t('analysis.col.route'),
      card: 'title',
      render: (r) => r.route.label ?? r.route.id,
    },
    {
      key: 'dir',
      title: t('analysis.col.deviation'),
      card: 'badge',
      render: (r) => {
        const above = r.direction === 'ABOVE';
        const c = above ? statusColours.red : statusColours.amber;
        return (
          <span data-testid={`exc-${r.direction}`} style={{ color: c.text, whiteSpace: 'nowrap' }}>
            {above ? (
              <ArrowUpOutlined style={{ color: c.solid }} />
            ) : (
              <ArrowDownOutlined style={{ color: c.solid }} />
            )}{' '}
            {t(above ? 'analysis.exc.above' : 'analysis.exc.below', {
              z: Math.abs(r.z).toFixed(1),
            })}
          </span>
        );
      },
    },
    {
      key: 'vt',
      title: t('analysis.col.vehicle_type'),
      render: (r) => r.vehicleType.name ?? '\u2014',
    },
    {
      key: 'rate',
      title: t('analysis.col.rate'),
      align: 'right',
      render: (r) => fullInr(r.ratedPaise),
    },
    {
      key: 'mean',
      title: t('analysis.col.mean'),
      priority: 2,
      align: 'right',
      render: (r) => fullInr(r.meanPaise),
    },
    {
      key: 'vendor',
      title: t('analysis.col.broker'),
      priority: 2,
      render: (r) => r.vendor?.firm ?? '\u2014',
    },
    {
      key: 'date',
      title: t('analysis.col.date'),
      priority: 2,
      render: (r) => formatDate(r.placedAt),
    },
    {
      key: 'sample',
      title: t('analysis.col.sample'),
      priority: 3,
      align: 'right',
      render: (r) => r.sample,
    },
    {
      key: 'imp',
      title: '',
      priority: 3,
      render: (r) => (r.imported ? t('analysis.imported') : ''),
      hideInCard: (r) => !r.imported,
    },
  ];
  return (
    <>
      <Filters f={f} set={set} showBranch>
        <Select
          value={sigma}
          style={{ width: 200 }}
          aria-label={t('analysis.filter.sigma')}
          onChange={(v) => set({ sigma: v === 2 ? undefined : String(v) })}
          options={SIGMAS.map((s) => ({ value: s, label: t('analysis.sigma', { n: s }) }))}
        />
      </Filters>
      <Typography.Paragraph type="secondary" data-testid="exception-rule">
        {t('analysis.exc.rule', { sigma, min: q.data?.minSample ?? 5 })}
      </Typography.Paragraph>
      <AdminTable<ExceptionRow>
        query={q}
        columns={cols}
        rowKey={(r) => r.id}
        page={page}
        pageSize={25}
        onPageChange={(p) => set({ page: String(p) })}
        empty={{ title: t('analysis.empty.exceptions') }}
        ariaLabel={t('analysis.tab.exceptions')}
      />
    </>
  );
}

/** W-ANA (ATOL-606) Rate analysis: seasonal pattern, regional comparison and the exceptions list. All figures are vendor rates. */
export default function RateAnalysisPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const canSee = usePermission(['rates.view']);
  const v = url.values;
  const f: AnalysisFilters = {
    routeId: v['routeId'],
    vehicleTypeId: v['vehicleTypeId'],
    branchId: v['branchId'],
  };
  const tab = ['seasonal', 'regional', 'exceptions'].includes(v['tab'] ?? '')
    ? (v['tab'] as string)
    : 'seasonal';
  const set: SetFn = (p) => url.set(p);
  if (!canSee) return <Forbidden />;
  return (
    <PageContainer title={t('analysis.title')} content={t('analysis.intro')}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('analysis.vendor_rates_only')}
      />
      <Tabs
        activeKey={tab}
        onChange={(k) => url.set({ tab: k === 'seasonal' ? undefined : k, page: undefined })}
        items={[
          {
            key: 'seasonal',
            label: t('analysis.tab.seasonal'),
            children: tab === 'seasonal' && (
              <SeasonalTab f={f} set={set} years={Number(v['years'] ?? 2) || 2} />
            ),
          },
          {
            key: 'regional',
            label: t('analysis.tab.regional'),
            children: tab === 'regional' && (
              <RegionalTab
                f={f}
                set={set}
                by={SUMMARY_BY.includes(v['by'] as SummaryBy) ? (v['by'] as SummaryBy) : 'region'}
              />
            ),
          },
          {
            key: 'exceptions',
            label: t('analysis.tab.exceptions'),
            children: tab === 'exceptions' && (
              <ExceptionsTab
                f={f}
                set={set}
                sigma={Number(v['sigma'] ?? 2) || 2}
                page={Number(v['page'] ?? 1) || 1}
              />
            ),
          },
        ]}
      />
      <Link to="/rates">{t('analysis.to_history')}</Link>
    </PageContainer>
  );
}
