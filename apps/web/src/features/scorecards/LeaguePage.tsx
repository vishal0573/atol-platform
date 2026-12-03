import { PageContainer } from '@ant-design/pro-components';
import { Button, Flex, Input, Segmented, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { QueryState } from '@/components/QueryState';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { HBarChart } from '@/features/dashboards/charts/lazy';
import { DataAsOf } from '@/features/dashboards/DataAsOf';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate } from '@/lib/dates';
import { seriesBlue } from '@/theme';
import {
  useInactiveBrokers,
  useLeague,
  useRefreshAllScores,
  useScoreList,
  type InactiveBroker,
  type LeagueLevel,
  type LeagueRow,
  type ScoreRow,
} from './api';
import { notify } from '@/app/notify';
import {
  LowSampleTag,
  NoActivityTag,
  RankText,
  ScoreBar,
  ScorePeriodFilter,
  TrendCell,
  fmtScore,
  periodFromUrl,
  periodText,
} from './ui';

type View = LeagueLevel | 'broker' | 'inactive';
const LEAGUE_VIEWS: LeagueLevel[] = ['branch', 'region', 'zone', 'employee'];

function rowHref(r: LeagueRow, level: LeagueLevel, qs: string): string | undefined {
  if (r.drill.scorecard)
    return `/reports/scorecards/${r.drill.scorecard.subjectType.toLowerCase()}/${r.drill.scorecard.subjectId}${qs}`;
  if (level === 'zone') return `/reports/drill?level=branch&zoneId=${r.id}`;
  return undefined;
}

/** W-ANA-07 Scorecards and league tables: branch, region, zone and employee league, broker scores, inactive brokers. */
export default function LeaguePage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const url = useUrlState();
  const canLeague = usePermission(['scores.league']);
  const canView = usePermission(['scores.view']);
  const canVendors = usePermission(['vendors.view']);
  const canInactive = canView && canVendors;
  const canRefresh = usePermission(['scores.config']);
  const refreshAll = useRefreshAllScores();

  const allowed: View[] = [
    ...(canLeague ? LEAGUE_VIEWS : []),
    ...(canView ? (['broker'] as View[]) : []),
    ...(canInactive ? (['inactive'] as View[]) : []),
  ];
  const asked = url.values['view'] as View | undefined;
  const view: View = asked && allowed.includes(asked) ? asked : (allowed[0] ?? 'branch');
  const period = periodFromUrl(url.values);
  const periodQs = new URLSearchParams(
    Object.entries(period).filter(([, v]) => v) as [string, string][],
  ).toString();
  const qs = periodQs ? `?${periodQs}` : '';
  const isLeague = (LEAGUE_VIEWS as string[]).includes(view);
  const level = (isLeague ? view : 'branch') as LeagueLevel;
  const search = url.values['q'] ?? '';
  const page = Number(url.values['page'] ?? 1) || 1;

  const league = useLeague({ ...period, level }, isLeague);
  const brokers = useScoreList(
    { ...period, subjectType: 'VENDOR', q: search || undefined, page, pageSize: 25 },
    view === 'broker',
  );
  const inactive = useInactiveBrokers(
    { q: search || undefined, page, pageSize: 25 },
    view === 'inactive',
  );

  const leagueCols: AdminColumn<LeagueRow>[] = [
    {
      key: 'rank',
      title: t('scorecards.rank'),
      render: (r) => <RankText rank={r.rank} />,
      width: 120,
    },
    { key: 'name', title: t(`scorecards.col.${level}`), card: 'title', render: (r) => r.name },
    {
      key: 'score',
      title: t('scorecards.score'),
      render: (r) => (r.noActivity ? <NoActivityTag /> : <ScoreBar score={r.score} />),
    },
    {
      key: 'trend',
      title: t('scorecards.col.trend'),
      priority: 2,
      render: (r) => <TrendCell trend={r.trend} previous={r.previousScore} />,
      hideInCard: (r) => r.noActivity,
    },
    {
      key: 'records',
      title: t('scorecards.col.records'),
      priority: 2,
      align: 'right',
      render: (r) => formatIndianNumber(r.sampleSize),
    },
    ...(level === 'region' || level === 'zone'
      ? [
          {
            key: 'branches',
            title: t('scorecards.col.branches'),
            priority: 3 as const,
            align: 'right' as const,
            render: (r: LeagueRow) => r.branches ?? '\u2014',
          },
        ]
      : []),
  ];

  const brokerCols: AdminColumn<ScoreRow>[] = [
    {
      key: 'rank',
      title: t('scorecards.rank'),
      render: (r) => <RankText rank={r.rank} />,
      width: 120,
    },
    { key: 'name', title: t('scorecards.view.broker'), card: 'title', render: (r) => r.name },
    {
      key: 'score',
      title: t('scorecards.score'),
      render: (r) => (r.noActivity ? <NoActivityTag /> : <ScoreBar score={r.score} />),
    },
    {
      key: 'flags',
      title: '',
      priority: 2,
      render: (r) => (r.lowVolume && !r.noActivity ? <LowSampleTag /> : null),
      hideInCard: (r) => !r.lowVolume || r.noActivity,
    },
    {
      key: 'records',
      title: t('scorecards.col.records'),
      priority: 2,
      align: 'right',
      render: (r) => formatIndianNumber(r.sampleSize),
    },
  ];

  const inactiveCols: AdminColumn<InactiveBroker>[] = [
    { key: 'firm', title: t('scorecards.view.broker'), card: 'title', render: (r) => r.firm },
    {
      key: 'days',
      title: t('scorecards.col.inactive_days'),
      render: (r) => t('scorecards.days', { n: formatIndianNumber(r.inactiveDays) }),
    },
    {
      key: 'last',
      title: t('scorecards.col.last_activity'),
      priority: 2,
      render: (r) => formatDate(r.lastActivityAt),
    },
    {
      key: 'quotes',
      title: t('scorecards.col.quotes'),
      priority: 2,
      align: 'right',
      render: (r) => r.quotes,
    },
    {
      key: 'trips',
      title: t('scorecards.col.trips'),
      priority: 3,
      align: 'right',
      render: (r) => r.trips,
    },
    {
      key: 'branch',
      title: t('scorecards.col.branch'),
      priority: 3,
      render: (r) => r.onboardingBranch?.name ?? '\u2014',
    },
    {
      key: 'app',
      title: t('scorecards.col.channel'),
      priority: 3,
      render: (r) => t(`scorecards.vendor.${r.appOrPhoneOnly === 'APP' ? 'app' : 'phone_only'}`),
    },
    {
      key: 'open',
      title: '',
      card: 'actions',
      render: (r) => (
        <Link to={`/brokers/vendors/${r.vendorId}`} onClick={(e) => e.stopPropagation()}>
          {t('scorecards.open')}
        </Link>
      ),
    },
  ];

  const ranked = (league.data?.data ?? []).filter((r) => r.score !== null);
  const idle = (league.data?.data ?? []).filter((r) => r.noActivity);

  const asOf = isLeague ? league.data?.asOf : view === 'broker' ? brokers.data?.asOf : undefined;

  return (
    <PageContainer
      title={t('scorecards.title')}
      content={t('scorecards.intro')}
      extra={<DataAsOf at={asOf ?? null} />}
    >
      <div style={{ overflowX: 'auto', marginBottom: 16 }}>
        <Segmented
          value={view}
          aria-label={t('scorecards.filter.view')}
          onChange={(v) => url.set({ view: String(v), q: undefined, page: undefined })}
          options={allowed.map((v) => ({ value: v, label: t(`scorecards.view.${v}`) }))}
        />
      </div>
      {view !== 'inactive' && (
        <ScorePeriodFilter
          value={period}
          onChange={url.set}
          action={
            canRefresh ? (
              <Button
                loading={refreshAll.isPending}
                onClick={async () => {
                  await refreshAll.mutateAsync();
                  notify.success(t('scorecards.refreshed_all'));
                }}
              >
                {t('scorecards.refresh_all')}
              </Button>
            ) : undefined
          }
        >
          {view === 'broker' && (
            <Input.Search
              allowClear
              style={{ width: 240 }}
              placeholder={t('scorecards.search_broker')}
              defaultValue={search}
              aria-label={t('scorecards.search_broker')}
              onSearch={(v) => url.set({ q: v || undefined })}
            />
          )}
        </ScorePeriodFilter>
      )}
      {view === 'inactive' && (
        <Flex gap={8} wrap align="center" style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            style={{ width: 260 }}
            placeholder={t('scorecards.search_broker')}
            aria-label={t('scorecards.search_broker')}
            defaultValue={search}
            onSearch={(v) => url.set({ q: v || undefined })}
          />
          <Typography.Text type="secondary" data-testid="inactive-threshold">
            {inactive.data ? t('scorecards.inactive_rule', { n: inactive.data.thresholdDays }) : ''}
          </Typography.Text>
        </Flex>
      )}

      {isLeague && (
        <Flex vertical gap={16}>
          <Typography.Text type="secondary">
            {t('scorecards.period_is', { period: periodText(league.data?.period) })}
          </Typography.Text>
          <QueryState
            query={league}
            skeleton={{ variant: 'list' }}
            isEmpty={(d) => d.data.length === 0}
            empty={{ title: t('scorecards.empty_league') }}
          >
            {() => (
              <>
                <ChartCard
                  title={t(`scorecards.chart.${level}`)}
                  summary={t('scorecards.chart.summary', {
                    n: ranked.length,
                    top: ranked[0]?.name ?? '\u2014',
                    score: fmtScore(ranked[0]?.score),
                  })}
                  testId="league-chart"
                  defaultView="table"
                  note={
                    idle.length > 0
                      ? t('scorecards.chart.idle_note', { n: idle.length })
                      : t('scorecards.chart.note')
                  }
                  chart={
                    <HBarChart
                      labels={ranked.map((r) => r.name)}
                      series={[
                        {
                          name: t('scorecards.score'),
                          colour: seriesBlue,
                          values: ranked.map((r) => r.score ?? 0),
                        },
                      ]}
                      max={100}
                      valueLabel={(v) => fmtScore(v)}
                      tooltip={(i) => {
                        const r = ranked[i];
                        return r
                          ? `<b>${r.name}</b><br/>${t('scorecards.score')}: ${fmtScore(r.score)}<br/>${t('scorecards.rank')}: ${r.rank ?? '-'}`
                          : '';
                      }}
                      onSelect={(i) => {
                        const r = ranked[i];
                        const href = r && rowHref(r, level, qs);
                        if (href) void nav(href);
                      }}
                    />
                  }
                  table={
                    <AdminTable<LeagueRow>
                      query={league}
                      columns={leagueCols}
                      rowKey={(r) => r.id}
                      pageSize={200}
                      ariaLabel={t(`scorecards.chart.${level}`)}
                      onRowClick={(r) => {
                        const href = rowHref(r, level, qs);
                        if (href) void nav(href);
                      }}
                      rowClassName={(r) => (r.noActivity ? 'row-muted' : '')}
                    />
                  }
                />
                {(level === 'zone' || level === 'region') && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {t('scorecards.rollup_note')}
                  </Typography.Text>
                )}
                <Typography.Paragraph
                  type="secondary"
                  style={{ fontSize: 12 }}
                  data-testid="league-footnote"
                >
                  {t('scorecards.formula')}
                </Typography.Paragraph>
              </>
            )}
          </QueryState>
        </Flex>
      )}

      {view === 'broker' && (
        <AdminTable<ScoreRow>
          query={brokers}
          columns={brokerCols}
          rowKey={(r) => r.subjectId}
          page={page}
          pageSize={25}
          onPageChange={(p) => url.set({ page: p })}
          empty={{ title: t('scorecards.empty_brokers') }}
          onRowClick={(r) => void nav(`/reports/scorecards/vendor/${r.subjectId}${qs}`)}
          ariaLabel={t('scorecards.view.broker')}
        />
      )}
      {view === 'inactive' && (
        <AdminTable<InactiveBroker>
          query={inactive}
          columns={inactiveCols}
          rowKey={(r) => r.vendorId}
          page={page}
          pageSize={25}
          onPageChange={(p) => url.set({ page: p })}
          empty={{ title: t('scorecards.empty_inactive') }}
          onRowClick={(r) => void nav(`/brokers/vendors/${r.vendorId}`)}
          ariaLabel={t('scorecards.view.inactive')}
        />
      )}
    </PageContainer>
  );
}
