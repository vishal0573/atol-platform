import { SearchOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const FINDER_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'vendor-finder',
    path: '/reports/vendor-finder',
    labelKey: 'finder.nav.finder',
    icon: <SearchOutlined />,
    perm: ['finder.view'],
  },
];
