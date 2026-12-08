import { MessageOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Reports group: WhatsApp inbox response report (US-M17-10). */
export const WA_RESPONSE_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'wa-response',
    path: '/reports/whatsapp-response',
    labelKey: 'waresp.nav',
    icon: <MessageOutlined />,
    perm: ['wa.report'],
  },
];
