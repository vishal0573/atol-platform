import { DatabaseOutlined, ImportOutlined, ToolOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Masters, Excel import and Settings (design 02: W-MST-01..07, W-ADM settings). */
export const MASTERS_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'masters',
    path: '/admin/masters',
    labelKey: 'masters.nav.masters',
    icon: <DatabaseOutlined />,
    perm: ['masters.view', 'clients.view'],
  },
  {
    key: 'imports',
    path: '/admin/imports',
    labelKey: 'masters.nav.imports',
    icon: <ImportOutlined />,
    perm: ['import.run'],
  },
  {
    key: 'settings',
    path: '/admin/settings',
    labelKey: 'masters.nav.settings',
    icon: <ToolOutlined />,
    perm: ['config.manage'],
  },
];
