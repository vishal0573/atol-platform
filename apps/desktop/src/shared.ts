// Contract between main, preload and the web app (mirrored by Window.atolDesktop in apps/web).

export const IPC = {
  notify: 'atol:notify',
  setBadge: 'atol:set-badge',
  setLanguage: 'atol:set-language',
  appInfo: 'atol:app-info',
  updateCheck: 'atol:update-check',
  updateInstall: 'atol:update-install',
  updateStatus: 'atol:update-status', // main -> renderer
  notificationClick: 'atol:notification-click', // main -> renderer
  idle: 'atol:idle', // main -> renderer: OS idle seconds
} as const;

export type Language = 'en' | 'hi';

export interface DesktopNotification {
  /** Stable id of the item (notification id); de-duplicates repeats. */
  id?: string;
  title: string;
  body: string;
  /** Critical alerts stay on screen until dismissed (escalations). */
  critical?: boolean;
  /** In-app path such as `/tasks/123`. Must start with a single `/`. */
  deepLink?: string | null;
}

export interface AppInfo {
  platform: string;
  appVersion: string;
  channel: 'staging' | 'stable';
  /** Socket.IO base URL for the packaged build (REST goes through the atol:// proxy); null when the web origin serves it. */
  socketUrl: string | null;
}

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available'; version: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'downloaded'; version: string }
  | { state: 'not-available' }
  | { state: 'error'; message: string }
  | { state: 'disabled' };
