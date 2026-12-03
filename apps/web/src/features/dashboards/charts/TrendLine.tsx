import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo } from 'react';
import { chartInk, seriesBlue } from '@/theme';

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

export interface TrendPoint {
  label: string;
  value: number;
  /** Few samples: drawn hollow. */
  hollow?: boolean;
  tip: string;
}

/** One series over time: 2 px line, 8 px markers with a 2 px surface ring, first and last value labelled. */
export default function TrendLine({
  points,
  format,
  yTitle,
}: {
  points: TrendPoint[];
  format: (v: number) => string;
  yTitle: string;
}) {
  const option = useMemo(() => {
    const last = points.length - 1;
    return {
      animation: false,
      grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (raw: unknown) =>
          points[(raw as { dataIndex: number }[])[0]?.dataIndex ?? 0]?.tip ?? '',
      },
      xAxis: {
        type: 'category',
        data: points.map((p) => p.label),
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
      series: [
        {
          type: 'line',
          data: points.map((p, i) => ({
            value: p.value,
            symbol: 'circle',
            symbolSize: 8,
            itemStyle: p.hollow
              ? { color: chartInk.surface, borderColor: seriesBlue, borderWidth: 2 }
              : { color: seriesBlue, borderColor: chartInk.surface, borderWidth: 2 },
            label: {
              show: i === 0 || i === last,
              position: 'top',
              color: chartInk.primary,
              fontSize: 12,
              formatter: () => format(p.value),
            },
          })),
          lineStyle: { color: seriesBlue, width: 2 },
        },
      ],
    };
  }, [points, format, yTitle]);
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      lazyUpdate
      style={{ height: 240, width: '100%' }}
    />
  );
}
