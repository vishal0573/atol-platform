import { app, ipcMain } from 'electron';
import log from 'electron-log/main';
import { IPC, type AppInfo } from '../shared';
import { resolveAppUrl } from './config';
import { registerNotificationBridge } from './notifications';
import { createTray } from './tray';
import { createMainWindow, showMainWindow } from './window';

// Logs: %APPDATA%/ATOL/logs (set via userData name below), file + console.
log.initialize();
log.transports.file.maxSize = 5 * 1024 * 1024;
app.setName('ATOL');

// Single instance: a second launch focuses the first window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());

  app.whenReady().then(() => {
    log.info(`ATOL desktop ${app.getVersion()} starting, portal ${resolveAppUrl().origin}`);

    ipcMain.handle(IPC.appInfo, (): AppInfo => ({
      platform: process.platform,
      appVersion: app.getVersion(),
    }));
    registerNotificationBridge();
    createMainWindow();
    createTray();

    app.on('activate', () => showMainWindow());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

process.on('uncaughtException', (err) => log.error('uncaughtException', err));
process.on('unhandledRejection', (err) => log.error('unhandledRejection', err));
