import { BarChartOutlined, DollarOutlined, TableOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const REGISTER_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'registers',
    path: '/reports/registers/enquiries',
    labelKey: 'registers.nav.registers',
    icon: <TableOutlined />,
    perm: ['reports.registers'],
  },
];

export const COST_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'comm-cost',
    path: '/communication/cost',
    labelKey: 'registers.nav.cost',
    icon: <DollarOutlined />,
    perm: ['comms.cost'],
  },
];

export const REPORTS_ICON = <BarChartOutlined />;
