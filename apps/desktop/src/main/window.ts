import { BrowserWindow, shell } from 'electron';
import log from 'electron-log/main';
import { join } from 'node:path';
import { MIN_WINDOW, resolveAppUrl } from './config';

let mainWindow: BrowserWindow | null = null;
export const getMainWindow = (): BrowserWindow | null => mainWindow;

export function createMainWindow(): BrowserWindow {
  const appUrl = resolveAppUrl();

  const win = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    show: false,
    title: 'ATOL',
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    mainWindow = null;
  });

  // Secure defaults: the window never navigates away from the portal origin, and every other link
  // opens in the system browser (ATOL-528).
  const isPortal = (target: string): boolean => {
    try {
      return new URL(target).origin === appUrl.origin;
    } catch {
      return false;
    }
  };
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!isPortal(url)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) void shell.openExternal(url);
    }
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log.error(`load failed (${code}) ${desc} ${url}`);
  });

  void win.loadURL(appUrl.toString());
  return win;
}

export function showMainWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
