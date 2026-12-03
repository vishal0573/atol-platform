import { EnvironmentOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const MAP_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'maps',
    path: '/maps',
    labelKey: 'maps.nav',
    icon: <EnvironmentOutlined />,
    perm: ['maps.view'],
  },
];
