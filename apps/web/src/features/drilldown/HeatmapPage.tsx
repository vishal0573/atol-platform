import { PageContainer } from '@ant-design/pro-components';
import { Alert, Segmented, Select, Table, Typography } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndianNumber } from '@atol/shared';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { BranchSelect, VehicleTypeSelect } from '@/features/supply/ui';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatMonthYear } from '@/lib/dates';
import { compactInr, fullInr } from '@/lib/money';
import { HeatmapChart } from './charts/lazy';
import { useHeatmap, type HeatmapResponse } from './api';
import { HEAT_STEPS } from './charts/HeatmapChart';

const ROUTE_COUNTS = [15, 30, 60];
const MONTH_COUNTS = [6, 12, 24];

/** W-ANA-04 Heatmap: route x month, volume of completed lines or the average vendor rate (ATOL-612). */
export default function HeatmapPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const v = url.values;
  const canRate = usePermission(['rates.view']);
  const kind = v['kind'] === 'rate' && canRate ? 'rate' : 'volume';
  const months = MONTH_COUNTS.includes(Number(v['months'])) ? Number(v['months']) : 24;
  const routes = ROUTE_COUNTS.includes(Number(v['routes'])) ? Number(v['routes']) : 30;
  const vehicleTypeId = v['vehicleTypeId'];
  const needsVehicle = kind === 'rate' && !vehicleTypeId;
  const q = useHeatmap(
    { kind, months, routes, vehicleTypeId, branchId: v['branchId'] },
    !needsVehicle,
  );
  const [renderMs, setRenderMs] = useState<number | null>(null);

  const fmt = useCallback(
    (val: number) => (kind === 'rate' ? compactInr(val, t) : formatIndianNumber(val)),
    [kind, t],
  );
  const full = useCallback(
    (val: number) =>
      kind === 'rate' ? fullInr(val) : t('heatmap.lines', { n: formatIndianNumber(val) }),
    [kind, t],
  );

  return (
    <PageContainer title={t('heatmap.title')} content={t('heatmap.intro')}>
      <ListToolbar>
        <Segmented
          value={kind}
          aria-label={t('heatmap.filter.kind')}
          onChange={(k) => url.set({ kind: k === 'volume' ? undefined : String(k) })}
          options={[
            { value: 'volume', label: t('heatmap.kind.volume') },
            ...(canRate ? [{ value: 'rate', label: t('heatmap.kind.rate') }] : []),
          ]}
        />
        {kind === 'rate' && (
          <div style={{ width: 220 }}>
            <VehicleTypeSelect
              value={vehicleTypeId}
              onChange={(x) => url.set({ vehicleTypeId: x as string | undefined })}
              ariaLabel={t('heatmap.filter.vehicle_type')}
              placeholder={t('heatmap.filter.pick_vehicle_type')}
            />
          </div>
        )}
        <div style={{ width: 200 }}>
          <BranchSelect
            value={v['branchId']}
            onChange={(x) => url.set({ branchId: x })}
            ariaLabel={t('heatmap.filter.branch')}
            placeholder={t('heatmap.filter.all_branches')}
          />
        </div>
        <Select
          value={months}
          style={{ width: 150 }}
          aria-label={t('heatmap.filter.months')}
          onChange={(m) => url.set({ months: m === 24 ? undefined : m })}
          options={MONTH_COUNTS.map((m) => ({ value: m, label: t('heatmap.months', { n: m }) }))}
        />
        <Select
          value={routes}
          style={{ width: 200 }}
          aria-label={t('heatmap.filter.routes')}
          onChange={(m) => url.set({ routes: m === 30 ? undefined : m })}
          options={ROUTE_COUNTS.map((m) => ({ value: m, label: t('heatmap.routes', { n: m }) }))}
        />
      </ListToolbar>
      {needsVehicle ? (
        <Alert type="info" showIcon message={t('heatmap.pick_vehicle_type')} />
      ) : (
        <QueryState
          query={q}
          skeleton={{ variant: 'detail' }}
          isEmpty={(d) => d.data.length === 0}
          empty={{ title: t('heatmap.empty') }}
        >
          {(d) => (
            <HeatBody d={d} fmt={fmt} full={full} renderMs={renderMs} onRendered={setRenderMs} />
          )}
        </QueryState>
      )}
    </PageContainer>
  );
}

function HeatBody({
  d,
  fmt,
  full,
  renderMs,
  onRendered,
}: {
  d: HeatmapResponse;
  fmt: (v: number) => string;
  full: (v: number) => string;
  renderMs: number | null;
  onRendered: (ms: number) => void;
}) {
  const { t } = useTranslation();
  const monthLabels = useMemo(() => d.months.map((m) => formatMonthYear(m)), [d.months]);
  const routeLabels = useMemo(() => d.routes.map((r) => r.label), [d.routes]);
  const grid = useMemo(() => {
    const m = new Map<string, number>();
    d.data.forEach(([mi, ri, val]) => m.set(`${ri}:${mi}`, val));
    return m;
  }, [d.data]);
  const tip = useCallback(
    (mi: number, ri: number, val: number) =>
      `<b>${routeLabels[ri]}</b><br/>${monthLabels[mi]}<br/>${full(val)}`,
    [routeLabels, monthLabels, full],
  );
  const peak = d.data.reduce<[number, number, number] | null>(
    (a, c) => (!a || c[2] > a[2] ? c : a),
    null,
  );
  const summary = t('heatmap.summary', {
    routes: d.routes.length,
    months: d.months.length,
    peak: peak ? `${routeLabels[peak[1]]}, ${monthLabels[peak[0]]}: ${full(peak[2])}` : '\u2014',
  });
  return (
    <ChartCard
      title={t(`heatmap.kind.${d.kind}`)}
      summary={summary}
      testId="heatmap"
      note={t('heatmap.note')}
      chart={
        <>
          <div
            data-testid="heatmap-canvas"
            data-render-ms={renderMs ?? ''}
            data-steps={HEAT_STEPS.length}
          >
            <HeatmapChart
              months={monthLabels}
              routes={routeLabels}
              data={d.data}
              min={d.min ?? 0}
              max={d.max ?? 0}
              format={fmt}
              tip={tip}
              onRendered={(ms) => {
                (window as unknown as { __heatmapRenderMs?: number }).__heatmapRenderMs = ms;
                onRendered(ms);
              }}
            />
          </div>
          {renderMs !== null && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('heatmap.rendered', { ms: renderMs })}
            </Typography.Text>
          )}
        </>
      }
      table={
        <Table
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={d.routes.map((r, ri) => ({ ...r, ri }))}
          scroll={{ x: 'max-content' }}
          aria-label={t(`heatmap.kind.${d.kind}`)}
          columns={[
            {
              title: t('heatmap.col.route'),
              fixed: 'left',
              width: 190,
              render: (_v, r) => r.label,
            },
            ...d.months.map((_m, mi) => ({
              title: monthLabels[mi],
              align: 'right' as const,
              render: (_v: unknown, r: { ri: number }) => {
                const val = grid.get(`${r.ri}:${mi}`);
                return val === undefined ? '\u2014' : fmt(val);
              },
            })),
          ]}
        />
      }
    />
  );
}
