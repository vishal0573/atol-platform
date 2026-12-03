import { Notification } from 'electron';
import log from 'electron-log/main';
import { IPC, type DesktopNotification } from '../shared';
import { tr } from './i18n';
import { isSafeDeepLink } from './security';
import { getMainWindow, showMainWindow } from './window';

// Keep references: a garbage-collected Notification loses its click handler.
const active = new Map<string, Notification>();
let seq = 0;

const xmlEscape = (s: string): string => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Windows toast that stays on screen (scenario=reminder) for critical alerts. */
function criticalToast(title: string, body: string): string {
  return (
    '<toast scenario="reminder"><visual><binding template="ToastGeneric">' +
    `<text>${xmlEscape(title)}</text><text>${xmlEscape(body)}</text></binding></visual>` +
    `<actions><action content="${xmlEscape(tr('dismiss'))}" arguments="dismiss" activationType="system"/></actions>` +
    '<audio src="ms-winsoundevent:Notification.Reminder"/></toast>'
  );
}

/** Focus the window and ask the web app to open the item's deep link. */
export function openDeepLink(link: string | null | undefined): void {
  showMainWindow();
  if (isSafeDeepLink(link)) getMainWindow()?.webContents.send(IPC.notificationClick, link);
}

export function showNativeNotification(p: DesktopNotification): boolean {
  if (!Notification.isSupported()) return false;
  const key = p.id ?? `n${++seq}`;
  active.get(key)?.close();
  const title = p.title.slice(0, 120);
  const body = p.body.slice(0, 400);
  const critical = !!p.critical && process.platform === 'win32';
  const n = new Notification({
    title,
    body,
    urgency: p.critical ? 'critical' : 'normal',
    ...(critical ? { toastXml: criticalToast(title, body) } : {}),
  });
  n.on('click', () => {
    active.delete(key);
    openDeepLink(p.deepLink);
  });
  n.on('close', () => active.delete(key));
  active.set(key, n);
  n.show();
  log.info('notification shown', { critical: !!p.critical, hasLink: isSafeDeepLink(p.deepLink) });
  return true;
}
