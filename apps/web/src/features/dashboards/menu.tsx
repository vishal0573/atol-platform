import { FunnelPlotOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const FUNNEL_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'funnels',
    path: '/reports/funnels',
    labelKey: 'dashboards.nav.funnels',
    icon: <FunnelPlotOutlined />,
    perm: ['analytics.funnels'],
  },
];
