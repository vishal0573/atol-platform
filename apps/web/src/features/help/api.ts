import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { currentLanguage } from '@/i18n';

export interface HelpVideo {
  id: string;
  screenKey: string;
  language: 'EN' | 'HI';
  title: string;
  url: string | null;
  hasFile: boolean;
  isActive: boolean;
}

export interface TourStep {
  n: number;
  screen: string;
  text: string;
}

export interface TourData {
  code: string;
  version: number;
  seen: boolean;
  status: 'DONE' | 'SKIPPED' | null;
  show: boolean;
  steps: TourStep[];
  helpdeskPhone: string | null;
}

/** The web portal has its own tour in the tour API (`partner`, `team`, `management`, `web`). */
export const TOUR_APP = 'web';

export const helpKeys = {
  all: ['help'] as const,
  videos: (lang: string, screenKey?: string) =>
    ['help', 'videos', lang, screenKey ?? null] as const,
  admin: ['help', 'videos-admin'] as const,
  tour: (lang: string, force: boolean) => ['help', 'tour', lang, force] as const,
  helpdesk: ['help', 'helpdesk'] as const,
};

/** Active videos in my language (one per screen). The key carries the UI language so a switch refetches. */
export const useHelpVideos = (screenKey?: string, enabled = true) =>
  useQuery({
    queryKey: helpKeys.videos(currentLanguage(), screenKey),
    enabled,
    queryFn: async () =>
      (
        await api.get<{ data: HelpVideo[] }>('/help-videos', {
          params: screenKey ? { screenKey } : undefined,
        })
      ).data.data,
  });

export const useAllVideos = (enabled: boolean) =>
  useQuery({
    queryKey: helpKeys.admin,
    enabled,
    queryFn: async () => (await api.get<{ data: HelpVideo[] }>('/help-videos/all')).data.data,
  });

export const useHelpdesk = () =>
  useQuery({
    queryKey: helpKeys.helpdesk,
    staleTime: 10 * 60_000,
    meta: { silent: true },
    queryFn: async () => (await api.get<{ phone: string | null }>('/help/helpdesk')).data.phone,
  });

export const useTour = (enabled: boolean, force = false) =>
  useQuery({
    queryKey: helpKeys.tour(currentLanguage(), force),
    enabled,
    staleTime: Infinity,
    meta: { silent: true },
    queryFn: async () =>
      (
        await api.get<{ tour: TourData | null }>('/help/tour', {
          params: { app: TOUR_APP, lang: currentLanguage(), ...(force ? { force: true } : {}) },
        })
      ).data.tour,
  });

/**
 * Help video keys that exist in the catalogue (seed-s6.ts, scripted in docs/training/video-scripts.md). Every key
 * `screenKeyFor` can return must be listed here; the help test checks this list against the seed file.
 */
export const HELP_VIDEO_KEYS = [
  'V-P-01',
  'V-P-02',
  'V-P-03',
  'V-P-04',
  'V-P-05',
  'V-P-06',
  'V-P-07',
  'V-P-09',
  'V-T-01',
  'V-T-02',
  'V-T-03',
  'V-T-06',
  'V-T-07',
  'V-M-01',
  'V-M-02',
  'V-M-03',
  'V-W-03',
] as const;

/** Screen shown when no route prefix matches: the staff task video (every route resolves to an existing key). */
export const DEFAULT_SCREEN_KEY = 'V-T-01';

/** Help video that belongs to a web screen (docs/design/07 s5.4); the longest matching route prefix wins. */
const SCREEN_KEYS: [prefix: string, key: (typeof HELP_VIDEO_KEYS)[number]][] = [
  ['/enquiries', 'V-T-03'],
  ['/placements', 'V-T-06'],
  ['/work', 'V-T-01'],
  ['/tasks', 'V-T-01'],
  ['/follow-ups', 'V-T-01'],
  ['/escalations', 'V-M-01'],
  // Approvals are the manager's decisions next to tasks and escalations.
  ['/approvals', 'V-M-01'],
  // Sign-in screens (login, forgot password, forced password change) use the sign-in video.
  ['/login', 'V-P-01'],
  ['/forgot-password', 'V-P-01'],
  ['/change-password', 'V-P-01'],
  // Settings (escalation ladder tab and the rest) sit with the administrator video.
  ['/admin/settings', 'V-W-03'],
  // Feature flags and requests for new scope are administrator screens too.
  ['/admin/feature-flags', 'V-W-03'],
  ['/admin/scope-requests', 'V-W-03'],
  ['/brokers', 'V-T-02'],
  ['/whatsapp', 'V-T-02'],
  ['/email', 'V-T-02'],
  ['/quotes', 'V-T-02'],
  ['/rates', 'V-T-07'],
  ['/dashboards', 'V-M-03'],
  // The SLA breach report is the manager's escalation view.
  ['/reports/sla', 'V-M-01'],
  // WhatsApp response and broker app adoption reports are management reports.
  ['/reports/whatsapp-response', 'V-M-03'],
  ['/reports/app-adoption', 'V-M-03'],
  ['/reports', 'V-M-03'],
  ['/briefing', 'V-M-02'],
  ['/admin', 'V-W-03'],
];

export function screenKeyFor(pathname: string): string {
  if (pathname === '/') return 'V-M-03';
  let best: [string, string] | undefined;
  for (const entry of SCREEN_KEYS) {
    const hit = pathname === entry[0] || pathname.startsWith(entry[0] + '/');
    if (hit && (!best || entry[0].length > best[0].length)) best = entry;
  }
  return best?.[1] ?? DEFAULT_SCREEN_KEY;
}
