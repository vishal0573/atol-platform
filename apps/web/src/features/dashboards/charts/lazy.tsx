import { Suspense, lazy, type ComponentProps } from 'react';
import { Skeleton } from 'antd';

// ECharts is a big chunk: the tiles render first and the charts stream in (dashboards must open in under 2 s).
const HBar = lazy(() => import('./HBarChart'));
const Trend = lazy(() => import('./TrendLine'));

const fallback = (
  <Skeleton.Node active style={{ width: '100%', height: 160 }}>
    {' '}
  </Skeleton.Node>
);

export function HBarChart(props: ComponentProps<typeof HBar>) {
  return (
    <Suspense fallback={fallback}>
      <HBar {...props} />
    </Suspense>
  );
}
export function TrendLine(props: ComponentProps<typeof Trend>) {
  return (
    <Suspense fallback={fallback}>
      <Trend {...props} />
    </Suspense>
  );
}
