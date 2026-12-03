import { RobotOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

/** Administration > AI usage and budget (W-AI-01). */
export const AI_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'ai-admin',
    path: '/admin/ai',
    labelKey: 'ai.nav.admin',
    icon: <RobotOutlined />,
    perm: ['config.ai'],
  },
];
