import { RiseOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const ANALYSIS_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'rate-analysis',
    path: '/reports/rate-analysis',
    labelKey: 'analysis.nav',
    icon: <RiseOutlined />,
    perm: ['rates.analysis'],
  },
];
