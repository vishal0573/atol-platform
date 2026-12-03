import { AlertOutlined, ApartmentOutlined, BorderOuterOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const DRILLDOWN_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'drill',
    path: '/reports/drill',
    labelKey: 'drill.nav',
    icon: <ApartmentOutlined />,
    perm: ['analytics.advanced'],
  },
  {
    key: 'heatmap',
    path: '/reports/heatmap',
    labelKey: 'heatmap.nav',
    icon: <BorderOuterOutlined />,
    perm: ['analytics.advanced'],
  },
  {
    key: 'trend-alerts',
    path: '/reports/trend-alerts',
    labelKey: 'trend.nav',
    icon: <AlertOutlined />,
    perm: ['analytics.advanced'],
  },
];
