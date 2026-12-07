import { BarChartOutlined, FileTextOutlined, MessageOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Communication group (concept 01): shared inbox, template manager, delivery log and cost. */
export const COMMUNICATION_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'wa-inbox',
    path: '/whatsapp',
    labelKey: 'wa.nav.inbox',
    icon: <MessageOutlined />,
    perm: ['wa.inbox'],
  },
  {
    key: 'wa-templates',
    path: '/whatsapp/templates',
    labelKey: 'wa.nav.templates',
    icon: <FileTextOutlined />,
    perm: ['comms.templates'],
  },
  {
    key: 'wa-log',
    path: '/whatsapp/log',
    labelKey: 'wa.nav.log',
    icon: <BarChartOutlined />,
    perm: ['comms.cost'],
  },
];
