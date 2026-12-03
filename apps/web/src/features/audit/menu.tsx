import { AuditOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Audit log (design 02: W-AUD-01). */
export const AUDIT_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'audit-log',
    path: '/admin/audit',
    labelKey: 'audit.nav.log',
    icon: <AuditOutlined />,
    perm: ['audit.view'],
  },
];
