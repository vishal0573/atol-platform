import type { TFunction } from 'i18next';
import type { NotificationItem } from './api';

const params = (n: NotificationItem) =>
  Object.fromEntries(Object.entries(n.params ?? {}).map(([k, v]) => [k, v ?? '']));

/**
 * The API sends keys (`notif.wa.quality.title`) and params, never finished text; the portal resolves
 * them in the viewer's language. A key that this build does not know falls back to the event type,
 * so an item is never blank.
 */
export function notificationText(
  n: NotificationItem,
  t: TFunction,
): { title: string; body: string } {
  const title = t(n.titleKey, {
    ...params(n),
    defaultValue: t('notifications.fallback_title', {
      type: t(`notifications.type.${n.type}`, { defaultValue: n.type }),
    }),
  });
  const body = n.bodyKey ? t(n.bodyKey, { ...params(n), defaultValue: '' }) : '';
  return { title, body };
}
