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

/** Help video of the web handbook (docs/design/07 s5.4) that belongs to the screen the user is on. */
const SCREEN_KEYS: [prefix: string, key: string][] = [
  ['/admin/imports', 'V-W-02'],
  ['/admin/masters', 'V-W-02'],
  ['/admin/user-access', 'V-W-03'],
  ['/admin/roles', 'V-W-04'],
  ['/admin/field-groups', 'V-W-04'],
  ['/admin/settings', 'V-W-05'],
  ['/whatsapp/templates', 'V-W-06'],
  ['/reports', 'V-W-07'],
  ['/rates', 'V-W-08'],
  ['/quotes', 'V-W-09'],
  ['/blacklist', 'V-W-10'],
  ['/email', 'V-W-11'],
  ['/admin/ai', 'V-W-12'],
  ['/admin/audit', 'V-W-13'],
  ['/reports/funnels', 'V-W-14'],
  ['/dashboards', 'V-W-14'],
];

export function screenKeyFor(pathname: string): string {
  let best: [string, string] | undefined;
  for (const entry of SCREEN_KEYS) {
    if (pathname.startsWith(entry[0]) && (!best || entry[0].length > best[0].length)) best = entry;
  }
  return best?.[1] ?? 'V-W-01';
}
