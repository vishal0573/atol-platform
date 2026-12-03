import { BarChartOutlined, MailOutlined, SettingOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Email entries of the Communication group (design 02: W-EML-01, W-EML-05; channel settings W-INT). */
export const EMAIL_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'email-inbox',
    path: '/email',
    labelKey: 'email.nav.inbox',
    icon: <MailOutlined />,
    perm: ['email.inbox'],
  },
  {
    key: 'email-sla',
    path: '/email/sla',
    labelKey: 'email.nav.sla',
    icon: <BarChartOutlined />,
    perm: ['email.report'],
  },
  {
    key: 'email-accounts',
    path: '/email/accounts',
    labelKey: 'email.nav.accounts',
    icon: <SettingOutlined />,
    perm: ['email.connect'],
  },
];
