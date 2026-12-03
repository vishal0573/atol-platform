import { ScheduleOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const SCHEDULE_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'schedules',
    path: '/reports/schedules',
    labelKey: 'schedules.nav',
    icon: <ScheduleOutlined />,
    perm: ['reports.schedule'],
  },
];
