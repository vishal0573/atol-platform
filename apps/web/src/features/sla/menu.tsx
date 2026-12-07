import { FieldTimeOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Reports group: SLA breach report (US-M07-11). */
export const SLA_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'sla-report',
    path: '/reports/sla',
    labelKey: 'sla.nav',
    icon: <FieldTimeOutlined />,
    perm: ['tasks.sla_report'],
  },
];
