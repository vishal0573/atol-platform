import { HeatmapChart as EHeatmap } from 'echarts/charts';
import { GridComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { useEffect, useMemo, useRef } from 'react';
import { chartInk, sequentialBlue } from '@/theme';

echarts.use([EHeatmap, GridComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);

/** Design 03 s7.1 sequential blue, 5 steps, light to dark (more = darker). */
export const HEAT_STEPS = sequentialBlue;

export interface HeatmapProps {
  months: string[];
  routes: string[];
  data: [number, number, number][];
  min: number;
  max: number;
  /** Text for one scale step and for a tooltip value. */
  format: (v: number) => string;
  tip: (monthIdx: number, routeIdx: number, value: number) => string;
  /** Called once with the milliseconds from mount to the first finished frame (the 2 s budget of ATOL-612). */
  onRendered?: (ms: number) => void;
}

export const ROW_H = 22;

/**
 * Route x month grid. Value = one hue, light to dark in five equal steps with the thresholds in the scale legend
 * (piecewise, so the legend is readable as numbers). Cells have a 1.5 px surface gap; hover or tap shows the exact value.
 * The table next to it carries the same numbers for screen readers (the canvas has no per-cell semantics).
 */
export default function HeatmapChart({
  months,
  routes,
  data,
  min,
  max,
  format,
  tip,
  onRendered,
}: HeatmapProps) {
  const t0 = useRef(performance.now());
  const done = useRef(false);
  useEffect(() => {
    t0.current = performance.now();
    done.current = false;
  }, [data]);
  const legend = useMemo(() => {
    const span = Math.max(1, max - min);
    const step = span / HEAT_STEPS.length;
    return HEAT_STEPS.map((color, i) => {
      const lo = i === 0 ? min : Math.round(min + step * i);
      const hi = i === HEAT_STEPS.length - 1 ? max : Math.round(min + step * (i + 1)) - 1;
      return { color, label: `${format(lo)} - ${format(Math.max(lo, hi))}` };
    });
  }, [min, max, format]);
  const option = useMemo(() => {
    const span = Math.max(1, max - min);
    const step = span / HEAT_STEPS.length;
    const pieces = HEAT_STEPS.map((color, i) => {
      const lo = i === 0 ? min : Math.round(min + step * i);
      const hi = i === HEAT_STEPS.length - 1 ? max : Math.round(min + step * (i + 1)) - 1;
      return {
        min: lo,
        max: Math.max(lo, hi),
        color,
        label: `${format(lo)} - ${format(Math.max(lo, hi))}`,
      };
    });
    return {
      animation: false,
      grid: { left: 12, right: 16, top: 20, bottom: 8, containLabel: true },
      tooltip: {
        position: 'top',
        confine: true,
        triggerOn: 'mousemove|click',
        formatter: (p: { value: [number, number, number] }) =>
          tip(p.value[0], p.value[1], p.value[2]),
      },
      xAxis: {
        type: 'category',
        data: months,
        position: 'top',
        splitArea: { show: false },
        axisLabel: { color: chartInk.secondary, fontSize: 12, interval: 0, rotate: 60 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: routes,
        inverse: true,
        axisLabel: { color: chartInk.primary, fontSize: 12, width: 190, overflow: 'truncate' },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      visualMap: {
        type: 'piecewise',
        pieces,
        show: false,
        outOfRange: { color: chartInk.grid },
      },
      series: [
        {
          type: 'heatmap',
          data,
          progressive: 0,
          itemStyle: { borderColor: chartInk.surface, borderWidth: 1.5, borderRadius: 2 },
          emphasis: { itemStyle: { borderColor: chartInk.primary, borderWidth: 2 } },
        },
      ],
    };
  }, [months, routes, data, min, max, format, tip]);
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          notMerge
          lazyUpdate={false}
          style={{ height: routes.length * ROW_H + 80, minWidth: 760, width: '100%' }}
          onEvents={{
            finished: () => {
              if (done.current) return;
              done.current = true;
              onRendered?.(Math.round(performance.now() - t0.current));
            },
          }}
        />
      </div>
      <ul
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 14px',
          listStyle: 'none',
          margin: '8px 0 0',
          padding: 0,
          fontSize: 12,
          color: chartInk.secondary,
        }}
      >
        {legend.map((l) => (
          <li key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden
              style={{ width: 18, height: 12, borderRadius: 2, background: l.color }}
            />
            {l.label}
          </li>
        ))}
      </ul>
    </>
  );
}
