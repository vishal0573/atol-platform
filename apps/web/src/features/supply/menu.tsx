import {
  CarOutlined,
  ContactsOutlined,
  IdcardOutlined,
  StopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Broker network sub-menu: vendors, vehicles, drivers (W-VND) and own fleet (W-FLT-01/02). */
export const BROKERS_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'brokers-vendors',
    path: '/brokers/vendors',
    labelKey: 'supply.nav.vendors',
    icon: <ContactsOutlined />,
    perm: ['vendors.view'],
  },
  {
    key: 'brokers-vehicles',
    path: '/brokers/vehicles',
    labelKey: 'supply.nav.vehicles',
    icon: <CarOutlined />,
    perm: ['vendors.view'],
  },
  {
    key: 'brokers-drivers',
    path: '/brokers/drivers',
    labelKey: 'supply.nav.drivers',
    icon: <IdcardOutlined />,
    perm: ['vendors.view'],
  },
  {
    key: 'brokers-blacklist',
    path: '/blacklist',
    labelKey: 'blacklist.nav',
    icon: <StopOutlined />,
    perm: ['blacklist.view'],
  },
  {
    key: 'fleet',
    path: '/fleet',
    labelKey: 'fleet.nav.own',
    icon: <TeamOutlined />,
    perm: ['ownfleet.update'],
  },
];
