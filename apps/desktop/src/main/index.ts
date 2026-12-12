import { app } from 'electron';
import log from 'electron-log/main';
import type { AppInfo } from '../shared';
import { resolveChannelConfig, resolveRemoteUrl, webRoot } from './config';
import { loadLanguage } from './i18n';
import { startIdleReporter } from './idle';
import { registerIpc } from './ipc';
import { initSentry } from './sentry';
import { applyRemoteCsp, registerAppProtocol, registerAppScheme } from './protocol';
import { APP_ORIGIN, originOf } from './security';
import { createTray } from './tray';
import { checkForUpdates, initUpdater, installUpdate } from './updater';
import { createMainWindow, showMainWindow } from './window';

// Logs: %APPDATA%/ATOL/logs, file + console.
log.initialize();
log.transports.file.maxSize = 5 * 1024 * 1024;
app.setName('ATOL');
app.setAppUserModelId('com.atol.desktop'); // required for Windows toasts
registerAppScheme();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Sentry must initialise before app 'ready'.
  const early = resolveChannelConfig();
  if (initSentry(early.channel, early.sentryDsn)) log.info('error reporting on');

  app.on('second-instance', () => showMainWindow());

  app.whenReady().then(() => {
    loadLanguage();
    const cfg = resolveChannelConfig();
    const remote = resolveRemoteUrl();
    const info: AppInfo = {
      platform: process.platform,
      appVersion: app.getVersion(),
      channel: cfg.channel,
      socketUrl: remote ? null : cfg.socketUrl,
    };
    const apiOrigin = new URL(cfg.apiBaseUrl).origin;
    const socketOrigin = new URL(cfg.socketUrl).origin;
    const connectOrigins = [apiOrigin, socketOrigin, socketOrigin.replace(/^http/, 'ws')];

    let appOrigin = APP_ORIGIN;
    let startUrl = `${APP_ORIGIN}/`;
    if (remote) {
      appOrigin = originOf(remote.toString());
      startUrl = remote.toString();
      // Same-origin API/socket (Vite proxy or hosted portal) plus the dev HMR socket.
      applyRemoteCsp([remote.origin.replace(/^http/, 'ws')], !app.isPackaged);
    } else {
      registerAppProtocol({ root: webRoot(), apiBaseUrl: cfg.apiBaseUrl, connectOrigins });
    }

    log.info(`ATOL desktop ${info.appVersion} (${cfg.channel}) loading ${appOrigin}`);
    registerIpc(appOrigin, info);
    createMainWindow({ appOrigin, startUrl, info });
    startIdleReporter();
    createTray({ check: () => void checkForUpdates(), install: () => void installUpdate() });
    initUpdater(cfg.updateUrl);

    app.on('activate', () => showMainWindow());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

process.on('uncaughtException', (err) => log.error('uncaughtException', err));
process.on('unhandledRejection', (err) => log.error('unhandledRejection', err));
