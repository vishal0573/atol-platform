import { MobileOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Reports group: broker app adoption (US-M13-13). */
export const ADOPTION_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'app-adoption',
    path: '/reports/app-adoption',
    labelKey: 'adoption.nav',
    icon: <MobileOutlined />,
    perm: ['quotes.adoption'],
  },
];
