/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SOCKET_URL?: string;
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_HELPDESK_PHONE?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  /** Exposed by the Electron preload (apps/desktop) when running inside the desktop shell. */
  atolDesktop?: {
    platform: string;
    appVersion: string;
    notify: (n: { title: string; body: string; critical?: boolean }) => Promise<boolean>;
  };
}
