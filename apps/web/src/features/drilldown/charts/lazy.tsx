import { Suspense, lazy, type ComponentProps } from 'react';
import { Skeleton } from 'antd';

const Heat = lazy(() => import('./HeatmapChart'));

export function HeatmapChart(props: ComponentProps<typeof Heat>) {
  return (
    <Suspense
      fallback={
        <Skeleton.Node active style={{ width: '100%', height: 300 }}>
          {' '}
        </Skeleton.Node>
      }
    >
      <Heat {...props} />
    </Suspense>
  );
}
