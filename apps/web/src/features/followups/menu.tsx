import { CalendarOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Escalations / work group: follow-up calendar next to tasks. */
export const FOLLOWUP_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'follow-ups',
    path: '/follow-ups',
    labelKey: 'followups.nav',
    icon: <CalendarOutlined />,
    perm: ['tasks.view'],
  },
];
