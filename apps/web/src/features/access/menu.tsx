import {
  SafetyCertificateOutlined,
  TableOutlined,
  UserDeleteOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Access sub-menu (design 02 A11: W-USR-03, W-USR-05). */
export const ACCESS_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'access-roles',
    path: '/admin/roles',
    labelKey: 'access.nav.roles',
    icon: <SafetyCertificateOutlined />,
    perm: ['access.roles'],
  },
  {
    key: 'access-matrix',
    path: '/admin/field-groups',
    labelKey: 'access.nav.matrix',
    icon: <TableOutlined />,
    perm: ['access.roles', 'access.field_groups'],
  },
  {
    key: 'access-users',
    path: '/admin/user-access',
    labelKey: 'access.nav.users',
    icon: <UserSwitchOutlined />,
    perm: ['access.roles', 'access.sessions'],
  },
  {
    key: 'access-deletions',
    path: '/admin/account-deletions',
    labelKey: 'access.nav.deletion',
    icon: <UserDeleteOutlined />,
    perm: ['access.sessions'],
  },
];
