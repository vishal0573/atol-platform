import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type DesktopNotification } from '../shared';

// The only surface the web app sees. Typed on the web side as Window.atolDesktop.
const api = {
  platform: process.platform,
  appVersion: process.versions.electron,
  notify: (n: DesktopNotification): Promise<boolean> => ipcRenderer.invoke(IPC.notify, n),
};

contextBridge.exposeInMainWorld('atolDesktop', api);
