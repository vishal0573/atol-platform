import { ReloadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Flex, Row, Tag, Typography } from 'antd';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { notify } from '@/app/notify';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { DataAsOf } from '@/features/dashboards/DataAsOf';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { TrendLine } from '@/features/dashboards/charts/lazy';
import { usePermission } from '@/hooks/usePermission';
import { formatMonthYear } from '@/lib/dates';
import { neutral, seriesBlue, statusColours } from '@/theme';
import {
  MEASURE_ORDER,
  measureCount,
  useRefreshScore,
  type MeasureCount,
  type PeriodParams,
  type ScoreDetail,
} from './api';
import { LowSampleTag, NoActivityTag, RankText, fmtScore, periodText } from './ui';

function CountText({ c }: { c: MeasureCount }) {
  const { t } = useTranslation();
  if (c.kind === 'ratio' && c.whole === 0) return <>{t('scorecards.count.none')}</>;
  if (c.kind === 'ratio')
    return (
      <>
        {t('scorecards.count.of', {
          part: formatIndianNumber(c.part),
          whole: formatIndianNumber(c.whole),
        })}
      </>
    );
  if (c.kind === 'rating')
    return <>{c.avg === null ? '\u2014' : t('scorecards.count.rating', { avg: c.avg, n: c.n })}</>;
  if (c.sec === null) return <>{'\u2014'}</>;
  return (
    <>
      {c.sec < 3600
        ? t('scorecards.count.minutes', { n: Math.max(1, Math.round(c.sec / 60)) })
        : t('scorecards.count.hours', { n: Math.round(c.sec / 360) / 10 })}
    </>
  );
}

/** One row per measure: name, bar (0 to 100), percentage and the counts behind it, and the weight actually used. */
function MeasureList({ d }: { d: ScoreDetail }) {
  const { t } = useTranslation();
  const m = d.metrics;
  const keys = MEASURE_ORDER[d.subjectType];
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="measure-list">
      {keys.map((k) => {
        const v = m.values?.[k] ?? null;
        const eff = m.effectiveWeights?.[k];
        return (
          <li
            key={k}
            data-testid={`measure-${k}`}
            style={{ padding: '10px 0', borderBottom: `1px solid ${neutral.grey100}` }}
          >
            <Flex justify="space-between" gap={8} wrap>
              <Typography.Text strong>{t(`scorecards.measure.${k}`)}</Typography.Text>
              <Typography.Text>
                {v === null ? t('scorecards.measure_no_data') : `${fmtScore(v)}`}
              </Typography.Text>
            </Flex>
            <div
              aria-hidden
              style={{ height: 8, borderRadius: 4, background: neutral.grey100, margin: '6px 0' }}
            >
              <div
                style={{
                  width: `${v ?? 0}%`,
                  height: 8,
                  borderRadius: 4,
                  background: seriesBlue,
                }}
              />
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              <CountText c={measureCount(k, m)} />
              {' \u00B7 '}
              {eff === undefined
                ? t('scorecards.weight_left_out')
                : t('scorecards.weight_used', { w: eff })}
            </Typography.Text>
          </li>
        );
      })}
    </ul>
  );
}

/** The formula in words, with the weights used for this subject (D-56). Always shown under a score. */
export function FormulaFootnote({ d }: { d: ScoreDetail }) {
  const { t } = useTranslation();
  const w = d.metrics.effectiveWeights ?? {};
  const parts = Object.entries(w).map(([k, v]) => `${t(`scorecards.measure.${k}`)} ${v}%`);
  const paused = d.footnote.pausedSecExcluded;
  return (
    <div data-testid="formula-footnote" style={{ fontSize: 12 }}>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
        {t('scorecards.formula')}
      </Typography.Paragraph>
      {parts.length > 0 && (
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
          {t('scorecards.formula_weights', { list: parts.join(', ') })}
        </Typography.Paragraph>
      )}
      {paused > 0 && (
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          {t('scorecards.paused_excluded', { n: Math.round(paused / 60) })}
        </Typography.Paragraph>
      )}
    </div>
  );
}

/** Scorecard of one employee, branch or broker: score, rank, measures with counts, trend, footnote. */
export function ScorecardBody({ d, period }: { d: ScoreDetail; period: PeriodParams }) {
  const { t } = useTranslation();
  const canRefresh = usePermission(['scores.view']);
  const refresh = useRefreshScore(d.subjectType, d.subjectId, period);
  const points = useMemo(
    () =>
      [...d.trend]
        .reverse()
        .filter((x) => x.score !== null)
        .map((x) => ({
          label:
            d.period.type === 'MONTH'
              ? formatMonthYear(x.periodStart.slice(0, 7))
              : x.periodStart.slice(5),
          value: x.score as number,
          hollow: x.sampleSize < 5,
          tip: `<b>${d.period.type === 'MONTH' ? formatMonthYear(x.periodStart.slice(0, 7)) : x.periodStart}</b><br/>${t('scorecards.score')}: ${fmtScore(x.score)}<br/>${t('scorecards.rank')}: ${x.rank ?? t('scorecards.not_ranked')}`,
        })),
    [d.trend, d.period.type, t],
  );
  const doRefresh = async () => {
    try {
      await refresh.mutateAsync();
      notify.success(t('scorecards.refreshed'));
    } catch (e) {
      notify.error(errorMessage(toAppError(e)));
    }
  };
  return (
    <Flex vertical gap={16} data-testid="scorecard">
      {d.vendor?.blacklisted && (
        <Alert
          type="error"
          showIcon
          message={t('scorecards.vendor.blacklisted')}
          description={d.vendor.blacklistReason ?? undefined}
        />
      )}
      <Card size="small">
        <Flex justify="space-between" align="flex-start" gap={16} wrap>
          <div>
            <Typography.Text type="secondary">{periodText(d.period)}</Typography.Text>
            {d.noActivity ? (
              <div style={{ margin: '8px 0' }}>
                <NoActivityTag />
                <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
                  {t('scorecards.no_activity_help')}
                </Typography.Paragraph>
              </div>
            ) : (
              <div
                style={{ fontSize: 48, lineHeight: '56px', fontWeight: 700 }}
                data-testid="score-hero"
              >
                {fmtScore(d.score)}
                <span style={{ fontSize: 18, fontWeight: 400 }}>{' / 100'}</span>
              </div>
            )}
            <Flex gap={8} wrap align="center">
              <Typography.Text>
                {t('scorecards.rank')}: <RankText rank={d.rank} />
                {d.rank === null && !d.noActivity && d.source === 'LIVE' && (
                  <>
                    {' ('}
                    <Link
                      to={`/reports/scorecards?view=${d.subjectType === 'EMPLOYEE' ? 'employee' : d.subjectType === 'VENDOR' ? 'broker' : 'branch'}&periodType=${period.periodType ?? 'MONTH'}${period.periodStart ? `&periodStart=${period.periodStart}` : ''}`}
                    >
                      {t('scorecards.rank_see_league')}
                    </Link>
                    {')'}
                  </>
                )}
              </Typography.Text>
              <Typography.Text type="secondary">
                {t('scorecards.sample', { n: formatIndianNumber(d.sampleSize) })}
              </Typography.Text>
              {d.lowVolume && !d.noActivity && <LowSampleTag />}
              {d.vendor && (
                <Tag>
                  {t(
                    `scorecards.vendor.${d.vendor.appOrPhoneOnly === 'APP' ? 'app' : 'phone_only'}`,
                  )}
                </Tag>
              )}
            </Flex>
          </div>
          <Flex vertical align="flex-end" gap={8}>
            <DataAsOf at={d.asOf} />
            {canRefresh && (
              <Button icon={<ReloadOutlined />} loading={refresh.isPending} onClick={doRefresh}>
                {t('scorecards.refresh')}
              </Button>
            )}
          </Flex>
        </Flex>
        {d.lowVolume && !d.noActivity && (
          <Alert
            style={{ marginTop: 12 }}
            type="warning"
            showIcon
            message={t('scorecards.low_sample_help')}
          />
        )}
      </Card>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card size="small" title={t('scorecards.measures')}>
            <MeasureList d={d} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard
            title={t('scorecards.trend.title')}
            summary={
              points.length < 2
                ? t('scorecards.trend.too_few')
                : t('scorecards.trend.summary', { n: points.length })
            }
            testId="score-trend"
            chart={
              points.length < 2 ? null : (
                <TrendLine points={points} format={fmtScore} yTitle={t('scorecards.score')} />
              )
            }
            table={
              <table style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'start' }}>{t('scorecards.col.period')}</th>
                    <th style={{ textAlign: 'end' }}>{t('scorecards.score')}</th>
                    <th style={{ textAlign: 'end' }}>{t('scorecards.rank')}</th>
                    <th style={{ textAlign: 'end' }}>{t('scorecards.col.records')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.trend.map((x) => (
                    <tr key={x.periodStart}>
                      <td>
                        {d.period.type === 'MONTH'
                          ? formatMonthYear(x.periodStart.slice(0, 7))
                          : x.periodStart}
                      </td>
                      <td style={{ textAlign: 'end' }}>{fmtScore(x.score)}</td>
                      <td style={{ textAlign: 'end' }}>{x.rank ?? '\u2014'}</td>
                      <td style={{ textAlign: 'end' }}>{formatIndianNumber(x.sampleSize)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          />
        </Col>
      </Row>
      <Card size="small" style={{ background: statusColours.grey.tint }}>
        <FormulaFootnote d={d} />
      </Card>
    </Flex>
  );
}
