import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';

export interface NotificationItem {
  id: string;
  type: string;
  titleKey: string;
  bodyKey: string | null;
  params: Record<string, string | number | boolean | null> | null;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  entityType: string | null;
  entityId: string | null;
  deepLink: string | null;
  requiresAck: boolean;
  acknowledgedAt: string | null;
  readAt: string | null;
  createdAt: string;
}

interface FeedPage {
  data: NotificationItem[];
  meta: { nextCursor: string | null; limit: number; unreadCount: number };
}

export const notifKeys = {
  all: ['notifications'] as const,
  count: ['notifications', 'count'] as const,
  feed: (p: Record<string, unknown>) => ['notifications', 'feed', p] as const,
  prefs: ['notifications', 'prefs'] as const,
};

export const useUnreadCount = (refetchInterval: number | false = false) =>
  useQuery({
    queryKey: notifKeys.count,
    refetchInterval,
    meta: { silent: true },
    queryFn: async () =>
      (await api.get<{ unreadCount: number }>('/me/notifications/unread-count')).data.unreadCount,
  });

export const useNotificationFeed = (p: { unread?: boolean; limit?: number }, enabled = true) =>
  useInfiniteQuery({
    queryKey: notifKeys.feed(p),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<FeedPage>('/me/notifications', {
          params: { unread: p.unread ? true : undefined, limit: p.limit ?? 20, cursor: pageParam },
        })
      ).data,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });

export interface PrefRow {
  type: string;
  mutable: boolean;
  muted: Record<string, boolean>;
}

export const usePreferences = () =>
  useQuery({
    queryKey: notifKeys.prefs,
    queryFn: async () =>
      (await api.get<{ data: PrefRow[] }>('/me/notification-preferences')).data.data,
  });

/** Where a `deepLink` leads inside the portal; `atol://tasks/1` style links map to `/tasks/1`. */
export function internalPath(link: string | null): string | null {
  if (!link) return null;
  if (link.startsWith('/')) return link;
  const m = /^atol:\/\/(.+)$/.exec(link);
  return m ? `/${m[1]}` : null;
}
