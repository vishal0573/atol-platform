import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type AppInfo,
  type DesktopNotification,
  type Language,
  type UpdateStatus,
} from '../shared';

// Sandboxed preload: this file is bundled as one script. It is the only surface the web app sees
// (typed there as Window.atolDesktop). No raw ipcRenderer, no generic channel access.
const arg = (name: string): string =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? '';

const subscribe = <T>(channel: string, cb: (v: T) => void): (() => void) => {
  const listener = (_e: Electron.IpcRendererEvent, v: T): void => cb(v);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

const api = {
  platform: process.platform,
  appVersion: arg('atol-version'),
  channel: arg('atol-channel') as AppInfo['channel'],
  socketUrl: arg('atol-socket-url') || null,
  notify: (n: DesktopNotification): Promise<boolean> => ipcRenderer.invoke(IPC.notify, n),
  setBadge: (count: number): Promise<boolean> => ipcRenderer.invoke(IPC.setBadge, count),
  setLanguage: (lang: Language): Promise<boolean> => ipcRenderer.invoke(IPC.setLanguage, lang),
  onNotificationClick: (cb: (deepLink: string) => void): (() => void) =>
    subscribe<string>(IPC.notificationClick, cb),
  onIdle: (cb: (idleSeconds: number) => void): (() => void) => subscribe<number>(IPC.idle, cb),
  update: {
    getStatus: (): Promise<{ update: UpdateStatus }> => ipcRenderer.invoke(IPC.appInfo),
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke(IPC.updateCheck),
    install: (): Promise<boolean> => ipcRenderer.invoke(IPC.updateInstall),
    onStatus: (cb: (s: UpdateStatus) => void): (() => void) =>
      subscribe<UpdateStatus>(IPC.updateStatus, cb),
  },
};

contextBridge.exposeInMainWorld('atolDesktop', api);
