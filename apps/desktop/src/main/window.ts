import { app, BrowserWindow, session, shell } from 'electron';
import log from 'electron-log/main';
import { join } from 'node:path';
import type { AppInfo } from '../shared';
import { MIN_WINDOW } from './config';
import { isAllowedExternalUrl, isAppNavigation } from './security';

let mainWindow: BrowserWindow | null = null;
export const getMainWindow = (): BrowserWindow | null =>
  mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;

export interface WindowOptions {
  /** Origin the window may show (atol://app, or the remote portal origin). */
  appOrigin: string;
  startUrl: string;
  info: AppInfo;
}

export const resourcePath = (name: string): string =>
  app.isPackaged ? join(process.resourcesPath, name) : join(__dirname, '../../resources', name);

export function createMainWindow(opts: WindowOptions): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    show: false,
    title: 'ATOL',
    icon: resourcePath('icons/icon.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      spellcheck: false,
      // Sync, read-only values for the preload (no IPC round trip, nothing secret).
      additionalArguments: [
        `--atol-version=${opts.info.appVersion}`,
        `--atol-channel=${opts.info.channel}`,
        `--atol-socket-url=${opts.info.socketUrl ?? ''}`,
      ],
    },
  });
  mainWindow = win;
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    mainWindow = null;
  });

  // Secure defaults (ATOL-528): no new windows; http(s) links go to the default browser through
  // the allowlist; the window never navigates away from the app origin.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url);
    else log.warn('blocked window.open', url);
    return { action: 'deny' };
  });
  const guard = (event: { preventDefault: () => void }, url: string): void => {
    if (isAppNavigation(url, opts.appOrigin)) return;
    event.preventDefault();
    if (isAllowedExternalUrl(url)) void shell.openExternal(url);
    else log.warn('blocked navigation', url);
  };
  win.webContents.on('will-navigate', guard);
  win.webContents.on('will-redirect', guard);
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());

  // Deny every permission request (camera, geolocation, ...) except notifications, which we handle natively.
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log.error(`load failed (${code}) ${desc} ${url}`);
  });

  void win.loadURL(opts.startUrl);
  return win;
}

export function showMainWindow(): void {
  const win = getMainWindow();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
