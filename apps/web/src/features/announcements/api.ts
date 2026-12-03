import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { currentLanguage } from '@/i18n';
import type { PageMeta } from '@/components/AdminTable';

export interface FeedItem {
  id: string;
  title: string;
  body: string;
  publishedAt: string | null;
  requireRead: boolean;
  hasAttachment: boolean;
  read: boolean;
}

export type AnnouncementStatus = 'SCHEDULED' | 'PUBLISHED' | 'WITHDRAWN';

export interface ManageView {
  id: string;
  title: string;
  titleHi: string | null;
  body: string;
  bodyHi: string | null;
  status: AnnouncementStatus;
  publishAt: string;
  publishedAt: string | null;
  expiresAt: string | null;
  requireRead: boolean;
  sendWhatsapp: boolean;
  recipientCount: number;
  hasAttachment: boolean;
  audience: {
    staff?: { all?: boolean; roles?: string[] };
    vendors?: { all?: boolean; types?: string[] };
    branchIds?: string[] | null;
  };
}

export interface AnnouncementDetail {
  id: string;
  title: string;
  body: string;
  status: AnnouncementStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  requireRead: boolean;
  hasAttachment: boolean;
  read: boolean;
  manage?: ManageView;
}

export interface Feed {
  data: FeedItem[];
  meta: PageMeta & { unreadCount: number };
}

export interface ReaderRow {
  kind: 'STAFF' | 'PARTNER';
  name: string;
  branchId: string | null;
  read: boolean;
  readAt: string | null;
}

export interface Reads {
  data: ReaderRow[];
  meta: PageMeta & { counts: { total: number; read: number; unread: number } };
}

export const annKeys = {
  all: ['announcements'] as const,
  feed: (lang: string, p: object) => ['announcements', 'feed', lang, p] as const,
  unread: (lang: string) => ['announcements', 'unread', lang] as const,
  manage: (p: object) => ['announcements', 'manage', p] as const,
  detail: (lang: string, id: string) => ['announcements', 'detail', lang, id] as const,
  reads: (id: string, p: object) => ['announcements', 'reads', id, p] as const,
};

/** The text language follows the signed-in user's language; the key carries the UI language so a switch refetches. */
export const useFeed = (p: { page: number; pageSize: number; unread?: boolean }) =>
  useQuery({
    queryKey: annKeys.feed(currentLanguage(), p),
    queryFn: async () => (await api.get<Feed>('/announcements', { params: p })).data,
    placeholderData: keepPreviousData,
  });

/** Newest unread announcement for the banner and the unread count for the header icon. */
export const useUnread = (enabled = true) =>
  useQuery({
    queryKey: annKeys.unread(currentLanguage()),
    enabled,
    refetchInterval: 5 * 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (
        await api.get<Feed>('/announcements', {
          params: { page: 1, pageSize: 3, unread: true },
        })
      ).data,
  });

export const useManageList = (p: { page: number; pageSize: number }, enabled: boolean) =>
  useQuery({
    queryKey: annKeys.manage(p),
    enabled,
    queryFn: async () =>
      (
        await api.get<{ data: ManageView[]; meta: PageMeta }>('/announcements/manage', {
          params: p,
        })
      ).data,
    placeholderData: keepPreviousData,
  });

export const useAnnouncement = (id: string | undefined) =>
  useQuery({
    queryKey: annKeys.detail(currentLanguage(), id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<AnnouncementDetail>(`/announcements/${id}`)).data,
  });

export const useReads = (
  id: string | undefined,
  p: { page: number; pageSize: number; branchId?: string; unreadOnly?: boolean },
) =>
  useQuery({
    queryKey: annKeys.reads(id ?? '', p),
    enabled: !!id,
    queryFn: async () => (await api.get<Reads>(`/announcements/${id}/reads`, { params: p })).data,
    placeholderData: keepPreviousData,
  });

/** Client-side mirror of the API limits (announce.limits default: title 100 characters, attachment 5 MB). */
export const TITLE_MAX = 100;
export const BODY_MAX = 4000;
export const ATTACH_MAX_MB = 5;
export const ATTACH_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const ATTACH_EXT = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
