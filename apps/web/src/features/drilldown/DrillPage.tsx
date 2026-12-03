import { CheckCircleFilled, ExclamationCircleFilled, RightOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Breadcrumb, Card, Col, DatePicker, Flex, Row, Select, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { HBarChart } from '@/features/dashboards/charts/lazy';
import { DataAsOf, oldestRefresh } from '@/features/dashboards/DataAsOf';
import { PeriodFilter, periodFromUrl } from '@/features/dashboards/PeriodFilter';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate, pickerDateFormat } from '@/lib/dates';
import { neutral, seriesBlue, seriesBlueTint, statusColours } from '@/theme';
import {
  COMPARE_MODES,
  useDrill,
  type CompareMode,
  type DrillLevel,
  type DrillResponse,
  type DrillRow,
} from './api';
import { DeltaText, pct } from './ui';

const LEVELS: DrillLevel[] = ['zone', 'branch', 'executive'];
const BEFORE_TINT = seriesBlueTint;
const nf = formatIndianNumber;

function levelOf(v: Record<string, string>): DrillLevel {
  if (v['branchId']) return 'executive';
  const l = v['level'] as DrillLevel;
  return LEVELS.includes(l) && l !== 'executive' ? l : 'zone';
}

/** Reconciliation: every child figure adds up to its parent (D-60), said in words with an icon. */
function Reconciled({ d }: { d: DrillResponse }) {
  const { t } = useTranslation();
  const ok = d.reconciliation.ok;
  const c = ok ? statusColours.green : statusColours.red;
  return (
    <Typography.Text
      data-testid="reconciliation"
      data-ok={ok}
      style={{ color: c.text, fontSize: 13 }}
    >
      {ok ? (
        <CheckCircleFilled style={{ color: c.solid }} />
      ) : (
        <ExclamationCircleFilled style={{ color: c.solid }} />
      )}{' '}
      {t(ok ? 'drill.reconciled' : 'drill.not_reconciled')}
    </Typography.Text>
  );
}

function ComparePanel({ d }: { d: DrillResponse }) {
  const { t } = useTranslation();
  const cmp = d.total.comparison;
  if (!cmp || !d.compare) return null;
  const rows = [
    [
      'enquiries',
      d.total.enquiries.received,
      cmp.enquiries.received,
      cmp.delta.enquiriesReceived,
      false,
    ],
    [
      'conversion',
      d.total.enquiries.conversionPct,
      cmp.enquiries.conversionPct,
      cmp.delta.conversionPct,
      true,
    ],
    [
      'requested',
      d.total.placements.requested,
      cmp.placements.requested,
      cmp.delta.placementsRequested,
      false,
    ],
    ['placed', d.total.placements.placed, cmp.placements.placed, cmp.delta.placementsPlaced, false],
    [
      'success',
      d.total.placements.successPct,
      cmp.placements.successPct,
      cmp.delta.successPct,
      true,
    ],
  ] as const;
  const show = (v: number | null, isPct: boolean) =>
    v === null ? '\u2014' : isPct ? `${v}%` : nf(v);
  return (
    <Card
      size="small"
      title={t('drill.compare.title')}
      data-testid="compare-panel"
      style={{ marginBottom: 16 }}
    >
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => r[0]}
        dataSource={[...rows]}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: t('drill.compare.metric'), render: (_v, r) => t(`drill.metric.${r[0]}`) },
          {
            title: (
              <>
                {t('drill.compare.now')}
                <div style={{ fontWeight: 400, fontSize: 12 }}>
                  {formatDate(d.period.from)} - {formatDate(d.period.to)}
                </div>
              </>
            ),
            align: 'right',
            render: (_v, r) => <strong>{show(r[1], r[4])}</strong>,
          },
          {
            title: (
              <>
                {t('drill.compare.before')}
                <div style={{ fontWeight: 400, fontSize: 12 }}>
                  {formatDate(d.compare.from)} - {formatDate(d.compare.to)}
                </div>
              </>
            ),
            align: 'right',
            render: (_v, r) => show(r[2], r[4]),
          },
          {
            title: t('drill.compare.change'),
            align: 'right',
            render: (_v, r) => <DeltaText delta={r[3]} points={r[4]} />,
          },
        ]}
      />
    </Card>
  );
}

/** W-ANA-01..03 Drill-down: zone, branch, executive in three clicks, with period comparison (ATOL-611 / 613). */
export default function DrillPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const url = useUrlState();
  const v = url.values;
  const level = levelOf(v);
  const period = periodFromUrl(v);
  const compare = (COMPARE_MODES as string[]).includes(v['compare'] ?? '')
    ? (v['compare'] as CompareMode)
    : 'none';
  const params = {
    period: period.period,
    from: period.from,
    to: period.to,
    level,
    zoneId: level === 'zone' ? undefined : v['zoneId'],
    branchId: level === 'executive' ? v['branchId'] : undefined,
    compare,
    ...(compare === 'custom' ? { compareFrom: v['compareFrom'], compareTo: v['compareTo'] } : {}),
  };
  const customReady = compare !== 'custom' || (!!v['compareFrom'] && !!v['compareTo']);
  const q = useDrill(customReady ? params : { ...params, compare: 'none' });
  const fresh = oldestRefresh(q.data?.freshness);

  const zoneLabel = v['zoneLabel'];
  const branchLabel = v['branchLabel'];
  const trail = new URLSearchParams(
    Object.entries(v).filter(([k]) =>
      ['period', 'from', 'to', 'compare', 'compareFrom', 'compareTo'].includes(k),
    ),
  );
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams(trail);
    Object.entries(extra).forEach(([k, val]) => val && p.set(k, val));
    return `/reports/drill?${p.toString()}`;
  };

  const open = (r: DrillRow) => {
    if (r.drill.level === 'branch')
      nav(link({ level: 'branch', zoneId: r.key, zoneLabel: r.label }));
    else if (r.drill.level === 'executive')
      nav(
        link({
          level: 'executive',
          branchId: r.key,
          branchLabel: r.label,
          zoneId: v['zoneId'] ?? '',
          zoneLabel: zoneLabel ?? '',
        }),
      );
  };
  const crumbs = [
    {
      title:
        level === 'zone' ? t('drill.company') : <Link to={link({})}>{t('drill.company')}</Link>,
    },
    ...(v['zoneId'] || level === 'branch'
      ? [
          {
            title:
              level === 'branch' ? (
                (q.data?.parent.label ?? zoneLabel ?? t('drill.all_branches'))
              ) : (
                <Link
                  to={link({
                    level: 'branch',
                    zoneId: v['zoneId'] ?? '',
                    zoneLabel: zoneLabel ?? '',
                  })}
                >
                  {zoneLabel ?? t('drill.zone')}
                </Link>
              ),
          },
        ]
      : []),
    ...(level === 'executive' ? [{ title: q.data?.parent.label ?? branchLabel ?? '\u2026' }] : []),
  ];

  const cmpRange = (
    <>
      <Select
        value={compare}
        style={{ width: 210 }}
        aria-label={t('drill.compare.mode')}
        onChange={(m: CompareMode) =>
          url.set({
            compare: m === 'none' ? undefined : m,
            compareFrom: undefined,
            compareTo: undefined,
          })
        }
        options={COMPARE_MODES.map((m) => ({ value: m, label: t(`drill.compare.mode_${m}`) }))}
      />
      {compare === 'custom' && (
        <DatePicker.RangePicker
          allowClear={false}
          format={pickerDateFormat}
          aria-label={t('drill.compare.range')}
          value={
            v['compareFrom'] && v['compareTo']
              ? [dayjs(v['compareFrom']), dayjs(v['compareTo'])]
              : null
          }
          onChange={(r) =>
            r?.[0] &&
            r[1] &&
            url.set({
              compareFrom: r[0].format('YYYY-MM-DD'),
              compareTo: r[1].format('YYYY-MM-DD'),
            })
          }
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
        />
      )}
    </>
  );

  return (
    <PageContainer
      title={t('drill.title')}
      content={t('drill.intro')}
      extra={<DataAsOf at={fresh.at} never={fresh.never} />}
    >
      <PeriodFilter
        value={period}
        onChange={url.set}
        showBranch={false}
        extra={cmpRange}
        onReload={() => void q.refetch()}
        reloading={q.isFetching}
      />
      <Breadcrumb
        separator={<RightOutlined style={{ fontSize: 10 }} />}
        items={crumbs}
        style={{ marginBottom: 16 }}
        data-testid="drill-crumbs"
      />
      {compare === 'custom' && !customReady && (
        <Typography.Paragraph type="secondary">
          {t('drill.compare.pick_range')}
        </Typography.Paragraph>
      )}
      <QueryState
        query={q}
        skeleton={{ variant: 'detail' }}
        isEmpty={(d) => d.rows.length === 0}
        empty={{ title: t('drill.empty') }}
      >
        {(d) => {
          const hasCmp = !!d.compare;
          return (
            <>
              <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                {(
                  [
                    ['enquiries', nf(d.total.enquiries.received)],
                    ['conversion', pct(d.total.enquiries.conversionPct)],
                    ['placed', nf(d.total.placements.placed)],
                    ['success', pct(d.total.placements.successPct)],
                  ] as const
                ).map(([k, val]) => (
                  <Col key={k} xs={12} lg={6}>
                    <Card size="small" data-testid={`drill-total-${k}`}>
                      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                        {t(`drill.metric.${k}`)}
                      </Typography.Text>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>{val}</div>
                    </Card>
                  </Col>
                ))}
              </Row>
              <ComparePanel d={d} />
              <div style={{ marginBottom: 8 }}>
                <Reconciled d={d} />
              </div>
              <ChartCard
                title={t(`drill.by.${d.level}`)}
                testId="drill-chart"
                defaultView="table"
                summary={t('drill.summary', {
                  n: d.rows.length,
                  level: t(`drill.level.${d.level}`),
                })}
                note={t('drill.rowhint', {
                  next:
                    d.level === 'zone'
                      ? t('drill.level.branch')
                      : d.level === 'branch'
                        ? t('drill.level.executive')
                        : '',
                })}
                chart={
                  <>
                    {hasCmp && (
                      <Flex gap={16} wrap style={{ marginBottom: 8, fontSize: 12 }}>
                        <span>
                          <span
                            aria-hidden
                            style={{
                              display: 'inline-block',
                              width: 12,
                              height: 8,
                              borderRadius: 2,
                              background: seriesBlue,
                            }}
                          />{' '}
                          {t('drill.compare.now')}
                        </span>
                        <span>
                          <span
                            aria-hidden
                            style={{
                              display: 'inline-block',
                              width: 12,
                              height: 8,
                              borderRadius: 2,
                              background: BEFORE_TINT,
                            }}
                          />{' '}
                          {t('drill.compare.before')}
                        </span>
                      </Flex>
                    )}
                    <HBarChart
                      labels={d.rows.map((r) => r.label)}
                      series={[
                        {
                          name: t('drill.compare.now'),
                          colour: seriesBlue,
                          values: d.rows.map((r) => r.enquiries.received),
                        },
                        ...(hasCmp
                          ? [
                              {
                                name: t('drill.compare.before'),
                                colour: BEFORE_TINT,
                                values: d.rows.map((r) => r.comparison?.enquiries.received ?? 0),
                              },
                            ]
                          : []),
                      ]}
                      valueLabel={(val) => nf(val)}
                      tooltip={(i) => {
                        const r = d.rows[i];
                        if (!r) return '';
                        return `<b>${r.label}</b><br/>${t('drill.metric.enquiries')}: ${nf(r.enquiries.received)}${r.comparison ? `<br/>${t('drill.compare.before')}: ${nf(r.comparison.enquiries.received)}` : ''}`;
                      }}
                      onSelect={(i) => d.rows[i] && open(d.rows[i])}
                    />
                  </>
                }
                table={
                  <Table<DrillRow>
                    size="small"
                    pagination={false}
                    rowKey="key"
                    dataSource={d.rows}
                    scroll={{ x: 'max-content' }}
                    onRow={(r) => ({
                      onClick: () => open(r),
                      style: { cursor: 'pointer' },
                    })}
                    summary={() => (
                      <Table.Summary.Row style={{ background: neutral.grey50 }}>
                        <Table.Summary.Cell index={0}>
                          <strong>{t('drill.total')}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={1} align="right">
                          <strong>{nf(d.total.enquiries.received)}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={2} align="right">
                          <strong>{pct(d.total.enquiries.conversionPct)}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={3} align="right">
                          <strong>{nf(d.total.placements.requested)}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={4} align="right">
                          <strong>{nf(d.total.placements.placed)}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={5} align="right">
                          <strong>{pct(d.total.placements.successPct)}</strong>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={6} />
                      </Table.Summary.Row>
                    )}
                    columns={[
                      { title: t(`drill.level.${d.level}`), render: (_v, r) => r.label },
                      {
                        title: t('drill.metric.enquiries'),
                        align: 'right',
                        render: (_v, r) => (
                          <>
                            {nf(r.enquiries.received)}
                            {r.comparison && (
                              <div style={{ fontSize: 12 }}>
                                <DeltaText delta={r.comparison.delta.enquiriesReceived} />
                                <Typography.Text type="secondary">
                                  {' '}
                                  ({nf(r.comparison.enquiries.received)})
                                </Typography.Text>
                              </div>
                            )}
                          </>
                        ),
                      },
                      {
                        title: t('drill.metric.conversion'),
                        align: 'right',
                        render: (_v, r) => (
                          <>
                            {pct(r.enquiries.conversionPct)}
                            {r.comparison && (
                              <div style={{ fontSize: 12 }}>
                                <DeltaText delta={r.comparison.delta.conversionPct} points />
                              </div>
                            )}
                          </>
                        ),
                      },
                      {
                        title: t('drill.metric.requested'),
                        align: 'right',
                        render: (_v, r) => nf(r.placements.requested),
                      },
                      {
                        title: t('drill.metric.placed'),
                        align: 'right',
                        render: (_v, r) => (
                          <>
                            {nf(r.placements.placed)}
                            {r.comparison && (
                              <div style={{ fontSize: 12 }}>
                                <DeltaText delta={r.comparison.delta.placementsPlaced} />
                              </div>
                            )}
                          </>
                        ),
                      },
                      {
                        title: t('drill.metric.success'),
                        align: 'right',
                        render: (_v, r) => pct(r.placements.successPct),
                      },
                      {
                        title: '',
                        render: (_v, r) =>
                          r.drill.level ? (
                            <Tag style={{ cursor: 'pointer' }}>
                              {t('drill.open', { next: t(`drill.level.${r.drill.level}`) })}{' '}
                              <RightOutlined style={{ fontSize: 10 }} />
                            </Tag>
                          ) : (
                            <Link
                              to={`/reports/registers/${r.drill.register ?? 'enquiries'}?${new URLSearchParams(r.drill.params ?? {}).toString()}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {t('drill.open_register')}
                            </Link>
                          ),
                      },
                    ]}
                  />
                }
              />
            </>
          );
        }}
      </QueryState>
    </PageContainer>
  );
}
