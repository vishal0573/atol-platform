import { ipcMain, Notification } from 'electron';
import log from 'electron-log/main';
import { IPC, type DesktopNotification } from '../shared';
import { showMainWindow } from './window';

/**
 * Native notification bridge (stub). The renderer calls window.atolDesktop.notify(...); the main
 * process shows an OS notification and focuses the window on click. Persistent critical alerts and
 * the socket-driven feed arrive with the notification module.
 */
export function registerNotificationBridge(): void {
  ipcMain.handle(IPC.notify, (_event, payload: DesktopNotification): boolean => {
    if (!payload || typeof payload.title !== 'string' || typeof payload.body !== 'string')
      return false;
    if (!Notification.isSupported()) return false;
    const n = new Notification({
      title: payload.title.slice(0, 120),
      body: payload.body.slice(0, 400),
      urgency: payload.critical ? 'critical' : 'normal',
    });
    n.on('click', showMainWindow);
    n.show();
    log.info('notification shown', { critical: !!payload.critical });
    return true;
  });
}
