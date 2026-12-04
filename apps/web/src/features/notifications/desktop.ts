/** Desktop alerts: Electron bridge when present, else the browser Notification API after an explicit opt-in. */
const KEY = 'atol.desktopAlerts';

export const isElectron = (): boolean => typeof window !== 'undefined' && !!window.atolDesktop;

export const browserAlertsSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

export function browserAlertsEnabled(): boolean {
  try {
    return (
      browserAlertsSupported() &&
      localStorage.getItem(KEY) === '1' &&
      Notification.permission === 'granted'
    );
  } catch {
    return false;
  }
}

/** Ask the browser for permission; stores the opt-in only when granted. Returns the resulting state. */
export async function enableBrowserAlerts(): Promise<NotificationPermission> {
  if (!browserAlertsSupported()) return 'denied';
  const p = await Notification.requestPermission();
  try {
    if (p === 'granted') localStorage.setItem(KEY, '1');
  } catch {
    /* ignore */
  }
  return p;
}

export function disableBrowserAlerts(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Never throws: an alert that cannot be shown must not break the app. */
export function showDesktopAlert(n: {
  id?: string;
  title: string;
  body: string;
  critical?: boolean;
  deepLink?: string | null;
}): void {
  try {
    const bridge = window.atolDesktop?.notify;
    if (bridge) {
      void bridge(n).catch(() => undefined);
      return;
    }
    if (browserAlertsEnabled())
      new Notification(n.title, {
        body: n.body,
        // critical alerts stay on screen until the user acts on them
        requireInteraction: !!n.critical,
        ...(n.id ? { tag: n.id } : {}),
      });
  } catch {
    /* ignore */
  }
}
