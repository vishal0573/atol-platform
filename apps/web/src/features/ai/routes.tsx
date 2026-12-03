import type { RouteObject } from 'react-router-dom';
import { guardedLazy } from '@/app/guardedLazy';

/** AI usage and budget admin (ATOL-513, 525) and the full daily briefing. */
export const aiRoutes: RouteObject[] = [
  { path: 'admin/ai', ...guardedLazy(['config.ai'], () => import('./AiAdminPage')) },
  { path: 'briefing', ...guardedLazy(['ai.briefing'], () => import('./BriefingPage')) },
];
