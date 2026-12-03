// Contract between the main process and the preload bridge (also mirrored by Window.atolDesktop in apps/web).

export const IPC = {
  notify: 'atol:notify',
  appInfo: 'atol:app-info',
} as const;

export interface DesktopNotification {
  title: string;
  body: string;
  /** Critical alerts stay on screen until dismissed (escalations). */
  critical?: boolean;
}

export interface AppInfo {
  platform: string;
  appVersion: string;
}
