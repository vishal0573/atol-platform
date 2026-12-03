import { app } from 'electron';
import log from 'electron-log/main';
import { autoUpdater } from 'electron-updater';
import { IPC, type UpdateStatus } from '../shared';
import { UPDATE_INTERVAL_MS } from './config';
import { tr } from './i18n';
import { showNativeNotification } from './notifications';
import { refreshTray } from './tray';
import { getMainWindow } from './window';

let status: UpdateStatus = { state: 'idle' };
let timer: NodeJS.Timeout | null = null;

export const getUpdateStatus = (): UpdateStatus => status;

function publish(next: UpdateStatus): void {
  status = next;
  refreshTray({ update: next });
  getMainWindow()?.webContents.send(IPC.updateStatus, next);
}

/**
 * ATOL-530. Generic provider, one feed URL per channel (config). Per-user NSIS install means no
 * admin rights. The update downloads in the background and installs on next quit; the app never
 * restarts on its own (only the explicit "restart to install" action does).
 */
export function initUpdater(feedUrl: string): void {
  if (!app.isPackaged && !process.env.ATOL_FORCE_UPDATER) {
    publish({ state: 'disabled' });
    return;
  }
  autoUpdater.logger = log;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl });

  autoUpdater.on('checking-for-update', () => publish({ state: 'checking' }));
  autoUpdater.on('update-available', (i) => publish({ state: 'available', version: i.version }));
  autoUpdater.on('update-not-available', () => publish({ state: 'not-available' }));
  autoUpdater.on('download-progress', (p) => {
    const version =
      status.state === 'downloading' || status.state === 'available' ? status.version : '';
    publish({ state: 'downloading', version, percent: p.percent });
  });
  autoUpdater.on('update-downloaded', (i) => {
    publish({ state: 'downloaded', version: i.version });
    // Visible, non-blocking: the user restarts when ready (or it installs on next quit).
    showNativeNotification({
      id: 'update',
      title: 'ATOL',
      body: tr('update.downloaded', { version: i.version }),
    });
  });
  autoUpdater.on('error', (e) => {
    log.warn('update error', e?.message);
    publish({ state: 'error', message: e?.message ?? 'unknown' });
  });

  void checkForUpdates();
  timer = setInterval(() => void checkForUpdates(), UPDATE_INTERVAL_MS);
  timer.unref();
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (status.state === 'disabled' || status.state === 'checking' || status.state === 'downloading')
    return status;
  if (status.state === 'downloaded') return status;
  try {
    await autoUpdater.checkForUpdates();
  } catch (e) {
    log.warn('update check failed', e);
  }
  return status;
}

/** Only meaningful after a download; called from an explicit user action. */
export function installUpdate(): boolean {
  if (status.state !== 'downloaded') return false;
  autoUpdater.quitAndInstall(false, true);
  return true;
}
