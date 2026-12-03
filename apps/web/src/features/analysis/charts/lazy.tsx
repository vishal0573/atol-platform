import { Suspense, lazy, type ComponentProps } from 'react';
import { Skeleton } from 'antd';

const Seasonal = lazy(() => import('./SeasonalChart'));

export function SeasonalChart(props: ComponentProps<typeof Seasonal>) {
  return (
    <Suspense
      fallback={
        <Skeleton.Node active style={{ width: '100%', height: 200 }}>
          {' '}
        </Skeleton.Node>
      }
    >
      <Seasonal {...props} />
    </Suspense>
  );
}
