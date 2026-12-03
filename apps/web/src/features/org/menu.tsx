import {
  BankOutlined,
  CalendarOutlined,
  ClusterOutlined,
  TeamOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Organisation sub-menu (design 02 A11: W-ORG-*, W-USR-01). */
export const ORG_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'org-chart',
    path: '/admin/org-chart',
    labelKey: 'org.nav.chart',
    icon: <ClusterOutlined />,
    perm: ['org.view'],
  },
  {
    key: 'org-structure',
    path: '/admin/org',
    labelKey: 'org.nav.structure',
    icon: <BankOutlined />,
    perm: ['org.view'],
  },
  {
    key: 'org-employees',
    path: '/admin/employees',
    labelKey: 'org.nav.employees',
    icon: <TeamOutlined />,
    perm: ['org.view'],
  },
  {
    key: 'org-levels',
    path: '/admin/levels',
    labelKey: 'org.nav.levels',
    icon: <UnorderedListOutlined />,
    perm: ['org.view'],
  },
  {
    key: 'org-holidays',
    path: '/admin/holidays',
    labelKey: 'org.nav.holidays',
    icon: <CalendarOutlined />,
    perm: ['org.view'],
  },
];
