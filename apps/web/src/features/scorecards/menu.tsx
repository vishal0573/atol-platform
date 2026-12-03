import { TrophyOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const SCORECARD_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'scorecards',
    path: '/reports/scorecards',
    labelKey: 'scorecards.nav.league',
    icon: <TrophyOutlined />,
    perm: ['scores.league', 'scores.view'],
  },
];
