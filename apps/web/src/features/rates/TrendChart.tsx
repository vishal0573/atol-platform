import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatInr, formatIndianNumber } from '@atol/shared';
import { brand, neutral } from '@/theme';

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

export interface MonthPoint {
  /** `YYYY-MM` */
  month: string;
  /** Display label, `Dec 2026` */
  label: string;
  avgPaise: number;
  n: number;
}

/** Fewer trips than this in a month is drawn hollow and called "few trips" (design 03 s7.2). */
export const FEW_TRIPS = 5;

/** Compact rupees for axis ticks: 1.25 L, 3.4 Cr (Hindi lakh / crore words come from the locale). */
export function compactInr(paise: number, t: (k: string) => string): string {
  const r = paise / 100;
  const trim = (n: number) => String(Math.round(n * 100) / 100);
  if (r >= 1e7) return `\u20B9${trim(r / 1e7)} ${t('rates.unit.crore')}`;
  if (r >= 1e5) return `\u20B9${trim(r / 1e5)} ${t('rates.unit.lakh')}`;
  return `\u20B9${formatIndianNumber(Math.round(r))}`;
}

/**
 * One question: how did the average paid rate move month by month? One series (no legend needed, the title names it),
 * 2 px line, 8 px markers, value labels at the first and last month, hollow marker for months with few trips.
 */
export function TrendChart({ points, title }: { points: MonthPoint[]; title: string }) {
  const { t } = useTranslation();
  const option = useMemo(() => {
    const last = points.length - 1;
    return {
      animation: false,
      grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (raw: unknown) => {
          const p = (raw as { dataIndex: number }[])[0];
          const m = points[p?.dataIndex ?? 0];
          if (!m) return '';
          const few = m.n < FEW_TRIPS ? ` - ${t('rates.chart.few_trips')}` : '';
          return `<b>${m.label}</b><br/>${formatInr(m.avgPaise)}<br/>${t('rates.chart.n', { n: m.n })}${few}`;
        },
      },
      xAxis: {
        type: 'category',
        data: points.map((p) => p.label),
        axisLabel: { color: neutral.grey600, fontSize: 12, hideOverlap: true, rotate: 0 },
        axisLine: { lineStyle: { color: neutral.grey300 } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        name: t('rates.chart.y_title'),
        nameTextStyle: { color: neutral.grey600, fontSize: 12, align: 'left' },
        axisLabel: {
          color: neutral.grey600,
          fontSize: 12,
          formatter: (v: number) => compactInr(v, t),
        },
        splitLine: { lineStyle: { color: neutral.grey100 } },
      },
      series: [
        {
          type: 'line',
          name: title,
          data: points.map((p) => ({
            value: p.avgPaise,
            itemStyle:
              p.n < FEW_TRIPS
                ? { color: neutral.white, borderColor: brand.blue, borderWidth: 2 }
                : { color: brand.blue, borderColor: neutral.white, borderWidth: 2 },
          })),
          symbol: 'circle',
          symbolSize: 9,
          lineStyle: { color: brand.blue, width: 2 },
          itemStyle: { color: brand.blue },
          label: {
            show: true,
            color: neutral.grey900,
            fontSize: 12,
            position: 'top',
            formatter: (p: { dataIndex: number }) =>
              p.dataIndex === 0 || p.dataIndex === last
                ? compactInr(points[p.dataIndex]?.avgPaise ?? 0, t)
                : '',
          },
        },
      ],
    };
  }, [points, title, t]);

  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      style={{ height: 280, width: '100%' }}
      opts={{ renderer: 'canvas' }}
    />
  );
}
