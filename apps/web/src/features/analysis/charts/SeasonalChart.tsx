import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo } from 'react';
import { categorical, chartInk } from '@/theme';

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

export interface YearSeries {
  year: number;
  /** 12 values, Jan to Dec; null where the year has no trips that month. */
  values: (number | null)[];
  ns: number[];
}

const SYMBOLS = ['circle', 'rect', 'triangle'] as const;

/**
 * Same route, one line per calendar year over Jan to Dec (design 03 s7.1: lines max 4). Colour follows the year's age
 * (this year = slot 1 blue, last year = slot 2, the year before = slot 3) and each year has its own marker shape, so
 * the lines differ without colour. Legend always present; 2 px lines, 8 px markers.
 */
export default function SeasonalChart({
  months,
  series,
  format,
  yTitle,
  currentYear,
  tip,
}: {
  months: string[];
  series: YearSeries[];
  format: (v: number) => string;
  yTitle: string;
  currentYear: number;
  tip: (monthIdx: number) => string;
}) {
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 24, top: 56, bottom: 8, containLabel: true },
      legend: {
        top: 0,
        left: 0,
        icon: 'roundRect',
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { color: chartInk.secondary, fontSize: 12 },
      },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (raw: unknown) => tip((raw as { dataIndex: number }[])[0]?.dataIndex ?? 0),
      },
      xAxis: {
        type: 'category',
        data: months,
        axisLabel: { color: chartInk.secondary, fontSize: 12, hideOverlap: true },
        axisLine: { lineStyle: { color: chartInk.axis } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        name: yTitle,
        nameTextStyle: { color: chartInk.secondary, fontSize: 12, align: 'left' },
        axisLabel: { color: chartInk.secondary, fontSize: 12, formatter: (v: number) => format(v) },
        splitLine: { lineStyle: { color: chartInk.grid } },
      },
      series: series.map((s) => {
        const slot = Math.min(2, Math.max(0, currentYear - s.year));
        const colour = categorical[slot] as string;
        return {
          type: 'line',
          name: String(s.year),
          connectNulls: false,
          symbol: SYMBOLS[slot],
          symbolSize: 8,
          lineStyle: { color: colour, width: 2 },
          itemStyle: { color: colour, borderColor: chartInk.surface, borderWidth: 2 },
          data: s.values,
        };
      }),
    }),
    [months, series, format, yTitle, currentYear, tip],
  );
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      lazyUpdate
      style={{ height: 300, width: '100%' }}
    />
  );
}
