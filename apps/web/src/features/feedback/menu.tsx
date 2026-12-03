import { SmileOutlined, TrophyOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const FEEDBACK_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'feedback',
    path: '/reports/feedback',
    labelKey: 'feedback.nav',
    icon: <SmileOutlined />,
    perm: ['feedback.view'],
  },
  {
    key: 'leaderboard',
    path: '/reports/leaderboard',
    labelKey: 'leaderboard.nav',
    icon: <TrophyOutlined />,
    perm: ['scores.league'],
  },
];
