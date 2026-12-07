import { AuditOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Holders of any approval permission see the inbox; the server decides what is in it (deadline extensions: BM and above). */
export const APPROVAL_PERMISSIONS = [
  'vendors.approve' as const,
  'blacklist.approve' as const,
  'quotes.approve_variance' as const,
  // MD / Director / administrator: decide admin change requests, and see their own (G1, D-91)
  'access.approvals' as const,
];

/** Work group: approvals next to tasks. */
export const APPROVAL_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'approvals',
    path: '/approvals',
    labelKey: 'approvals.nav',
    icon: <AuditOutlined />,
    perm: APPROVAL_PERMISSIONS,
  },
];
