import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

/** The Electron preload API (apps/desktop), absent in the browser: every helper here is a no-op then. */
export const desktopApi = (): Window['atolDesktop'] =>
  typeof window === 'undefined' ? undefined : window.atolDesktop;

/** In-app paths only (`/tasks/1`); anything else from a native click is ignored. */
export const isInAppPath = (p: unknown): p is string =>
  typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && !p.includes('\\');

/**
 * Desktop shell bridge, mounted once in the header: native-notification clicks navigate to the
 * item's deep link, the unread count drives the tray + taskbar badge, and the UI language (EN/HI)
 * is mirrored so the tray menu follows it.
 */
export function useDesktopBridge(unread: number): void {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';

  useEffect(() => {
    const off = desktopApi()?.onNotificationClick((link) => {
      if (isInAppPath(link)) navigate(link);
    });
    return () => off?.();
  }, [navigate]);

  useEffect(() => {
    void desktopApi()
      ?.setBadge(unread)
      .catch(() => undefined);
  }, [unread]);

  useEffect(() => {
    void desktopApi()
      ?.setLanguage(lang)
      .catch(() => undefined);
  }, [lang]);
}
