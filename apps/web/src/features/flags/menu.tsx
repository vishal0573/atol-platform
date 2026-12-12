import { ApiOutlined, FileAddOutlined, ToolOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > Feature flags, and Requests for new scope (US-M16-10). */
export const FLAG_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'feature-flags',
    path: '/admin/feature-flags',
    labelKey: 'flags.nav',
    icon: <ToolOutlined />,
    perm: ['config.flags'],
  },
  {
    key: 'scope-requests',
    path: '/admin/scope-requests',
    labelKey: 'scope.nav',
    icon: <FileAddOutlined />,
    perm: ['config.flags'],
  },
  {
    key: 'integrations',
    path: '/admin/integrations',
    labelKey: 'integrations.nav',
    icon: <ApiOutlined />,
    perm: ['config.manage'],
  },
];
