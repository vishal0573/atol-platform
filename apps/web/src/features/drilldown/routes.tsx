import { Navigate, type RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

const ADV = ['analytics.advanced' as const];

export const drilldownRoutes: RouteObject[] = [
  { path: 'reports/drill', ...guardedLazy(ADV, () => import('./DrillPage')) },
  { path: 'reports/heatmap', ...guardedLazy(ADV, () => import('./HeatmapPage')) },
  { path: 'reports/trend-alerts', ...guardedLazy(ADV, () => import('./TrendAlertsPage')) },
  // deep link carried by the trend alert notification (D-59)
  { path: 'analytics/heatmap', element: <Navigate to="/reports/heatmap?kind=rate" replace /> },
];
