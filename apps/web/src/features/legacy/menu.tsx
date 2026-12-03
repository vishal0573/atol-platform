import { ApiOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Legacy integration (W-INT-01, ATOL-628). */
export const LEGACY_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'legacy',
    path: '/admin/integration',
    labelKey: 'legacy.nav.monitor',
    icon: <ApiOutlined />,
    perm: ['integration.view'],
  },
];
