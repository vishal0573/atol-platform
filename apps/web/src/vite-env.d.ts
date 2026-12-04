/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SOCKET_URL?: string;
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_HELPDESK_PHONE?: string;
  readonly VITE_GOOGLE_MAPS_BROWSER_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  /** Exposed by the Electron preload (apps/desktop) when running inside the desktop shell. */
  atolDesktop?: {
    platform: string;
    appVersion: string;
    channel: 'staging' | 'stable';
    /** Socket.IO base URL when the portal is served from the bundled files; null otherwise. */
    socketUrl: string | null;
    notify: (n: {
      id?: string;
      title: string;
      body: string;
      critical?: boolean;
      deepLink?: string | null;
    }) => Promise<boolean>;
    setBadge: (count: number) => Promise<boolean>;
    setLanguage: (lang: 'en' | 'hi') => Promise<boolean>;
    /** System idle seconds, sent about every 15 s by the desktop shell (powerMonitor). */
    onIdle?: (cb: (idleSeconds: number) => void) => () => void;
    onNotificationClick: (cb: (deepLink: string) => void) => () => void;
    update: {
      getStatus: () => Promise<{ update: DesktopUpdateStatus }>;
      check: () => Promise<DesktopUpdateStatus>;
      install: () => Promise<boolean>;
      onStatus: (cb: (s: DesktopUpdateStatus) => void) => () => void;
    };
  };
}

type DesktopUpdateStatus = { state: string; version?: string; percent?: number; message?: string };
