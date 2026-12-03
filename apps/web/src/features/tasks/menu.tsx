import { AlertOutlined, CheckSquareOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Escalations group: my / team tasks (W-ESC-01) and the escalation board (W-ESC-02). */
export const TASKS_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'tasks',
    path: '/tasks',
    labelKey: 'tasks.nav.tasks',
    icon: <CheckSquareOutlined />,
    perm: ['tasks.view'],
  },
  {
    key: 'escalation-board',
    path: '/escalations',
    labelKey: 'tasks.nav.board',
    icon: <AlertOutlined />,
    perm: ['tasks.view'],
  },
];
