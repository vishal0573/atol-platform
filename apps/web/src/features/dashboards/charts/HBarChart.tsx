import { BarChart, ScatterChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo } from 'react';
import { chartInk } from '@/theme';

echarts.use([
  BarChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);

export interface HBarSeries {
  name: string;
  colour: string;
  values: number[];
  /** Per-bar colour (a funnel's loss branch); falls back to `colour`. */
  colours?: string[];
}
export interface HBarTarget {
  /** Index into `labels`. */
  index: number;
  value: number;
  text: string;
}
export interface HBarChartProps {
  labels: string[];
  series: HBarSeries[];
  stacked?: boolean;
  /** Text for the value label at the end of each bar of a single series. */
  valueLabel?: (value: number, index: number) => string;
  /** Tooltip rows for one category (value first, name second). */
  tooltip?: (index: number) => string;
  targets?: HBarTarget[];
  axisFormatter?: (v: number) => string;
  max?: number;
  onSelect?: (index: number, series: number) => void;
}

const ROW = 44;

/**
 * Horizontal bars for magnitude: <= 24 px thick, 4 px rounded data end, square at the baseline, hairline grid, 2 px
 * surface gap between stacked segments, value at the tip of single-series bars. Targets are drawn as a dark tick.
 */
export default function HBarChart({
  labels,
  series,
  stacked,
  valueLabel,
  tooltip,
  targets,
  axisFormatter,
  max,
  onSelect,
}: HBarChartProps) {
  const option = useMemo(() => {
    const single = series.length === 1 && !stacked;
    return {
      animation: false,
      grid: {
        left: 8,
        right: single ? 96 : 24,
        top: stacked ? 36 : 12,
        bottom: 8,
        containLabel: true,
      },
      legend: stacked
        ? {
            top: 0,
            left: 0,
            icon: 'roundRect',
            itemWidth: 12,
            itemHeight: 8,
            textStyle: { color: chartInk.secondary, fontSize: 12 },
          }
        : { show: false },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'none' },
        confine: true,
        formatter: (raw: unknown) => {
          const p = (raw as { dataIndex: number }[])[0];
          return tooltip && p ? tooltip(p.dataIndex) : '';
        },
      },
      xAxis: {
        type: 'value',
        min: 0,
        minInterval: 1,
        max,
        axisLabel: { color: chartInk.secondary, fontSize: 12, formatter: axisFormatter },
        splitLine: { lineStyle: { color: chartInk.grid } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: labels,
        axisLabel: { color: chartInk.primary, fontSize: 12, width: 150, overflow: 'truncate' },
        axisLine: { lineStyle: { color: chartInk.axis } },
        axisTick: { show: false },
      },
      series: [
        ...series.map((s) => ({
          type: 'bar',
          name: s.name,
          stack: stacked ? 'total' : undefined,
          barMaxWidth: 24,
          itemStyle: {
            color: s.colour,
            borderRadius: stacked ? 0 : [0, 4, 4, 0],
            ...(stacked ? { borderColor: chartInk.surface, borderWidth: 2 } : {}),
          },
          label: single
            ? {
                show: true,
                position: 'right',
                color: chartInk.primary,
                fontSize: 12,
                formatter: (p: { value: number; dataIndex: number }) =>
                  valueLabel ? valueLabel(p.value, p.dataIndex) : String(p.value),
              }
            : { show: false },
          data: s.values.map((v, i) => ({
            value: v,
            itemStyle: s.colours?.[i] ? { color: s.colours[i] } : undefined,
          })),
          emphasis: { focus: 'self' },
        })),
        ...(targets?.length
          ? [
              {
                type: 'scatter',
                name: 'target',
                silent: true,
                z: 10,
                symbol: 'rect',
                symbolSize: [3, 34],
                itemStyle: { color: chartInk.target },
                label: {
                  show: true,
                  position: 'right',
                  color: chartInk.primary,
                  fontSize: 12,
                  formatter: (p: { dataIndex: number }) => targets[p.dataIndex]?.text ?? '',
                },
                data: targets.map((t) => [t.value, t.index]),
              },
            ]
          : []),
      ],
    };
  }, [labels, series, stacked, valueLabel, tooltip, targets, axisFormatter, max]);

  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      lazyUpdate
      style={{ height: labels.length * ROW + (stacked ? 64 : 32), width: '100%', minHeight: 120 }}
      onEvents={{
        click: (e: { seriesIndex?: number; dataIndex?: number }) => {
          if (e.dataIndex !== undefined && (e.seriesIndex ?? 0) < series.length)
            onSelect?.(e.dataIndex, e.seriesIndex ?? 0);
        },
      }}
    />
  );
}
