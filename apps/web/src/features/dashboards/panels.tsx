import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Space, Table, Typography } from 'antd';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { formatMonthYear } from '@/lib/dates';
import {
  SOURCE_ORDER,
  seriesBlue,
  seriesSlate,
  sourceColour,
  statusColours,
  type SourceKey,
} from '@/theme';
import type { Drill, EnquiryRow, LostRow, PlacementRow, ShareRow, TargetMarker } from './api';
import { ChartCard } from './ChartCard';
import { HBarChart, TrendLine } from './charts/lazy';
import { drillHref } from './drill';
import { fmtPct } from './KpiTile';

const nf = formatIndianNumber;

/** Target status as icon + words (never colour alone). */
export function TargetNote({ name, marker }: { name: string; marker?: TargetMarker }) {
  const { t } = useTranslation();
  if (!marker || marker.status === 'NONE' || marker.targetPct === null)
    return (
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {name}: {t('dashboards.target.none')}
      </Typography.Text>
    );
  const ok = marker.status === 'GREEN';
  const c = ok ? statusColours.green : statusColours.red;
  return (
    <Typography.Text
      style={{ fontSize: 13, color: c.text }}
      data-testid="target-note"
      data-target-status={marker.status}
    >
      {ok ? (
        <CheckCircleFilled style={{ color: c.solid }} />
      ) : (
        <CloseCircleFilled style={{ color: c.solid }} />
      )}{' '}
      {name}: {fmtPct(marker.actualPct)}{' '}
      {t(ok ? 'dashboards.target.met' : 'dashboards.target.missed', {
        target: marker.targetPct,
        gap: Math.abs(marker.gapPct ?? 0),
      })}
    </Typography.Text>
  );
}

function useGo() {
  const navigate = useNavigate();
  return (d: Drill | undefined) => {
    const href = drillHref(d);
    if (href) navigate(href);
  };
}

const ViewList = ({ drill }: { drill: Drill }) => {
  const { t } = useTranslation();
  const href = drillHref(drill);
  return href ? <Link to={href}>{t('dashboards.view_list')}</Link> : null;
};

export function EnquiryFunnelCard({
  row,
  title,
  note,
}: {
  row: EnquiryRow;
  title: string;
  note?: string;
}) {
  const { t } = useTranslation();
  const go = useGo();
  const stages = row.stages;
  const received = row.counts['received'] ?? 0;
  const good = row.counts['goodRate'] ?? 0;
  const labels = useMemo(() => stages.map((s) => t(`dashboards.stage.${s.key}`)), [stages, t]);
  const series = useMemo(
    () => [
      {
        name: title,
        colour: seriesBlue,
        values: stages.map((s) => s.count),
        colours: stages.map((s) => (s.key === 'rateNotUpdated' ? seriesSlate : seriesBlue)),
      },
    ],
    [stages, title],
  );
  const targets = useMemo(() => {
    const out: { index: number; value: number; text: string }[] = [];
    const conv = row.targets['conversion']?.targetPct;
    const rs = row.targets['rateSentInTime']?.targetPct;
    const ci = stages.findIndex((s) => s.key === 'converted');
    const ri = stages.findIndex((s) => s.key === 'rateSentInTime');
    if (conv != null && ci >= 0)
      out.push({
        index: ci,
        value: (conv / 100) * received,
        text: t('dashboards.target.tick', { pct: conv }),
      });
    if (rs != null && ri >= 0)
      out.push({
        index: ri,
        value: (rs / 100) * good,
        text: t('dashboards.target.tick', { pct: rs }),
      });
    return out;
  }, [row.targets, stages, received, good, t]);
  const valueLabel = (v: number, i: number) => {
    const p = stages[i]?.pctOfTotal;
    return p == null ? nf(v) : `${nf(v)} \u00B7 ${p}%`;
  };
  const tooltip = (i: number) => {
    const s = stages[i];
    if (!s) return '';
    return `<b>${nf(s.count)}</b> ${labels[i]}<br/>${t('dashboards.col.pct_total')}: ${fmtPct(s.pctOfTotal)}${
      s.pctOfParent != null && s.parent
        ? `<br/>${t('dashboards.of_parent', { pct: s.pctOfParent, parent: t(`dashboards.stage.${s.parent}`) })}`
        : ''
    }`;
  };
  const summary = t('dashboards.funnel.enquiry_summary', {
    received: nf(received),
    converted: nf(row.counts['converted'] ?? 0),
    pct: fmtPct(row.rates.conversionPct),
  });
  return (
    <ChartCard
      testId="funnel-enquiry"
      title={title}
      summary={summary}
      note={note}
      chart={
        <>
          <HBarChart
            labels={labels}
            series={series}
            targets={targets}
            valueLabel={valueLabel}
            tooltip={tooltip}
            onSelect={(i) => go(stages[i]?.drill)}
          />
          <Space direction="vertical" size={2} style={{ marginTop: 4 }}>
            <TargetNote name={t('dashboards.rate.conversion')} marker={row.targets['conversion']} />
            <TargetNote
              name={t('dashboards.rate.rate_sent_in_time')}
              marker={row.targets['rateSentInTime']}
            />
          </Space>
        </>
      }
      table={
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={stages}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.stage'), render: (_v, s) => t(`dashboards.stage.${s.key}`) },
            { title: t('dashboards.col.count'), align: 'right', render: (_v, s) => nf(s.count) },
            {
              title: t('dashboards.col.pct_parent'),
              align: 'right',
              render: (_v, s) => fmtPct(s.pctOfParent),
            },
            {
              title: t('dashboards.col.pct_total'),
              align: 'right',
              render: (_v, s) => fmtPct(s.pctOfTotal),
            },
            { title: '', render: (_v, s) => <ViewList drill={s.drill} /> },
          ]}
        />
      }
    />
  );
}

export function PlacementFunnelCard({
  row,
  title,
  note,
}: {
  row: PlacementRow;
  title: string;
  note?: string;
}) {
  const { t } = useTranslation();
  const go = useGo();
  const stages = row.stages;
  const requested = stages.find((s) => s.key === 'requested')?.count ?? 0;
  const labels = stages.map((s) => t(`dashboards.pstage.${s.key}`));
  const series = [
    {
      name: title,
      colour: seriesBlue,
      values: stages.map((s) => s.count),
      colours: stages.map((s) =>
        s.key === 'failed' || s.key === 'cancelled' ? seriesSlate : seriesBlue,
      ),
    },
  ];
  const tg = row.target;
  const targets =
    tg.targetPct != null
      ? [
          {
            index: stages.findIndex((s) => s.key === 'placed'),
            value: (tg.targetPct / 100) * requested,
            text: t('dashboards.target.tick', { pct: tg.targetPct }),
          },
        ]
      : [];
  const summary = t('dashboards.funnel.placement_summary', {
    requested: nf(requested),
    placed: nf(row.counts['placed'] ?? 0),
    pct: fmtPct(row.success.ratePct),
    unit: t(`dashboards.unit.${row.success.unit}`),
  });
  return (
    <ChartCard
      testId="funnel-placement"
      title={title}
      summary={summary}
      note={note}
      chart={
        <>
          <HBarChart
            labels={labels}
            series={series}
            targets={targets}
            valueLabel={(v) => nf(v)}
            tooltip={(i) => `<b>${nf(stages[i]?.count ?? 0)}</b> ${labels[i] ?? ''}`}
            onSelect={(i) => go(stages[i]?.drill)}
          />
          <TargetNote
            name={t('dashboards.rate.success', { unit: t(`dashboards.unit.${row.success.unit}`) })}
            marker={{ ...tg, actualPct: row.success.ratePct }}
          />
        </>
      }
      table={
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={stages}
          scroll={{ x: 'max-content' }}
          columns={[
            {
              title: t('dashboards.col.stage'),
              render: (_v, s) => t(`dashboards.pstage.${s.key}`),
            },
            { title: t('dashboards.col.count'), align: 'right', render: (_v, s) => nf(s.count) },
            { title: '', render: (_v, s) => <ViewList drill={s.drill} /> },
          ]}
        />
      }
    />
  );
}

const norm = (k: string) => (k === 'OWN' ? 'OWN_FLEET' : k);
const srcLabel = (t: (k: string) => string, k: string) => t(`dashboards.source.${norm(k)}`);

export function VehicleShareCard({
  total,
  groups,
  title,
  note,
}: {
  total: ShareRow;
  groups?: ShareRow[];
  title: string;
  note?: string;
}) {
  const { t } = useTranslation();
  const go = useGo();
  const grouped = !!groups && groups.length > 0;
  const rows = grouped ? groups : [total];
  const keys = SOURCE_ORDER.filter((k) =>
    rows.some((r) => r.sources.some((s) => norm(s.key) === k)),
  );
  const ranked = [...total.sources];
  const summary = ranked.length
    ? t('dashboards.share.summary', {
        n: nf(total.total),
        top: srcLabel(t, ranked[0]?.key ?? ''),
        pct: ranked[0]?.pct ?? 0,
      })
    : t('dashboards.share.empty');
  const colourOf = (k: string) =>
    sourceColour[(norm(k) in sourceColour ? norm(k) : 'UNKNOWN') as SourceKey];
  const labelOf = (r: ShareRow) => r.label ?? t('dashboards.share.total');
  return (
    <ChartCard
      testId="vehicle-share"
      title={title}
      summary={summary}
      note={note}
      chart={
        ranked.length === 0 ? (
          <Typography.Text type="secondary">{t('dashboards.share.empty')}</Typography.Text>
        ) : grouped ? (
          <HBarChart
            stacked
            max={100}
            axisFormatter={(v) => `${v}%`}
            labels={rows.map(labelOf)}
            series={keys.map((k) => ({
              name: srcLabel(t, k),
              colour: colourOf(k),
              values: rows.map((r) => r.sources.find((s) => norm(s.key) === k)?.pct ?? 0),
            }))}
            tooltip={(i) => {
              const r = rows[i];
              return r
                ? `<b>${labelOf(r)}</b> \u00B7 ${nf(r.total)}<br/>${r.sources
                    .map((s) => `${srcLabel(t, s.key)}: <b>${s.pct ?? 0}%</b> (${nf(s.count)})`)
                    .join('<br/>')}`
                : '';
            }}
            onSelect={(i, si) => {
              const k = keys[si];
              go(rows[i]?.sources.find((s) => norm(s.key) === k)?.drill);
            }}
          />
        ) : (
          <HBarChart
            labels={ranked.map((s) => srcLabel(t, s.key))}
            series={[
              {
                name: title,
                colour: seriesBlue,
                values: ranked.map((s) => s.count),
                colours: ranked.map((s) => colourOf(s.key)),
              },
            ]}
            valueLabel={(v, i) => `${nf(v)} \u00B7 ${ranked[i]?.pct ?? 0}%`}
            tooltip={(i) =>
              `<b>${nf(ranked[i]?.count ?? 0)}</b> ${srcLabel(t, ranked[i]?.key ?? '')}`
            }
            onSelect={(i) => go(ranked[i]?.drill)}
          />
        )
      }
      table={
        <Table
          size="small"
          pagination={false}
          rowKey={(r) => r.key ?? 'total'}
          dataSource={rows}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.group'), render: (_v, r) => labelOf(r) },
            ...keys.map((k) => ({
              title: srcLabel(t, k),
              align: 'right' as const,
              render: (_v: unknown, r: ShareRow) => {
                const s = r.sources.find((x) => norm(x.key) === k);
                if (!s) return '\u2014';
                const href = drillHref(s.drill);
                const text = `${nf(s.count)} (${s.pct ?? 0}%)`;
                return href ? <Link to={href}>{text}</Link> : text;
              },
            })),
          ]}
        />
      }
    />
  );
}

export function LostCard({
  rows,
  total,
  title,
  note,
}: {
  rows: LostRow[];
  total?: number;
  title: string;
  note?: string;
}) {
  const { t } = useTranslation();
  const go = useGo();
  const name = (r: LostRow) => r.label ?? t('dashboards.lost.unspecified');
  const summary = rows.length
    ? t('dashboards.lost.summary', {
        n: nf(total ?? rows.reduce((a, r) => a + r.count, 0)),
        top: name(rows[0] as LostRow),
      })
    : t('dashboards.lost.empty');
  return (
    <ChartCard
      testId="lost-business"
      title={title}
      summary={summary}
      note={note}
      chart={
        rows.length === 0 ? (
          <Typography.Text type="secondary">{t('dashboards.lost.empty')}</Typography.Text>
        ) : (
          <HBarChart
            labels={rows.map(name)}
            series={[{ name: title, colour: seriesBlue, values: rows.map((r) => r.count) }]}
            valueLabel={(v, i) =>
              `${nf(v)}${rows[i]?.pct != null ? ` \u00B7 ${rows[i]?.pct}%` : ''}`
            }
            tooltip={(i) => `<b>${nf(rows[i]?.count ?? 0)}</b> ${name(rows[i] as LostRow)}`}
            onSelect={(i) => go(rows[i]?.drill)}
          />
        )
      }
      table={
        <Table
          size="small"
          pagination={false}
          rowKey={(r) => r.key ?? 'none'}
          dataSource={rows}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.reason'), render: (_v, r) => name(r) },
            { title: t('dashboards.col.count'), align: 'right', render: (_v, r) => nf(r.count) },
            {
              title: t('dashboards.col.pct_total'),
              align: 'right',
              render: (_v, r) => fmtPct(r.pct),
            },
            { title: '', render: (_v, r) => <ViewList drill={r.drill} /> },
          ]}
        />
      }
    />
  );
}

export interface MonthValue {
  month: string;
  value: number;
  n?: number;
}

/** One-series monthly trend with the table twin. `format` renders a value (compact ₹ on the axis, full in the tooltip). */
export function MonthTrendCard({
  title,
  yTitle,
  points,
  axis,
  full,
  lowSample = 5,
}: {
  title: string;
  yTitle: string;
  points: MonthValue[];
  axis: (v: number) => string;
  full: (v: number) => string;
  lowSample?: number;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  const pts = points.map((p) => ({
    label: formatMonthYear(p.month, lang),
    value: p.value,
    hollow: p.n !== undefined && p.n < lowSample,
    tip: `<b>${formatMonthYear(p.month, lang)}</b><br/>${full(p.value)}${p.n !== undefined ? `<br/>${t('dashboards.trend.n', { n: p.n })}` : ''}`,
  }));
  const first = pts[0];
  const last = pts[pts.length - 1];
  const summary =
    !first || !last
      ? t('dashboards.trend.empty')
      : pts.length === 1
        ? t('dashboards.trend.summary_one', { month: first.label, v: axis(first.value) })
        : t('dashboards.trend.summary', {
            from: first.label,
            to: last.label,
            a: axis(first.value),
            b: axis(last.value),
          });
  return (
    <ChartCard
      testId={`trend-${yTitle}`}
      title={title}
      summary={summary}
      note={
        points.some((p) => p.n !== undefined && p.n < lowSample)
          ? t('dashboards.trend.hollow_note', { n: lowSample })
          : undefined
      }
      chart={pts.length === 0 ? null : <TrendLine points={pts} format={axis} yTitle={yTitle} />}
      table={
        <Table
          size="small"
          pagination={false}
          rowKey="month"
          dataSource={points}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.month'), render: (_v, p) => formatMonthYear(p.month, lang) },
            { title: yTitle, align: 'right', render: (_v, p) => full(p.value) },
            ...(points.some((p) => p.n !== undefined)
              ? [
                  {
                    title: t('dashboards.col.samples'),
                    align: 'right' as const,
                    render: (_v: unknown, p: MonthValue) => (p.n === undefined ? '' : nf(p.n)),
                  },
                ]
              : []),
          ]}
        />
      }
    />
  );
}
