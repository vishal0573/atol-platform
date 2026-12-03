import { NotificationOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Communication group: the sender's announcements (readers use the header icon). */
export const ANNOUNCEMENT_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'announcements',
    path: '/announcements',
    labelKey: 'announcements.nav',
    icon: <NotificationOutlined />,
    perm: ['announce.send'],
  },
];
