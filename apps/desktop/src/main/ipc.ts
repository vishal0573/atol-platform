import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import log from 'electron-log/main';
import { z } from 'zod';
import { IPC, type AppInfo } from '../shared';
import { setUnreadBadge } from './badge';
import { setLanguage } from './i18n';
import { showNativeNotification } from './notifications';
import { isSafeDeepLink, isTrustedSender } from './security';
import { checkForUpdates, getUpdateStatus, installUpdate } from './updater';
import { getMainWindow } from './window';

const notifySchema = z.object({
  id: z.string().max(100).optional(),
  title: z.string().min(1).max(500),
  body: z.string().max(2000),
  critical: z.boolean().optional(),
  deepLink: z
    .string()
    .nullish()
    .refine((v) => v == null || isSafeDeepLink(v)),
});
const badgeSchema = z.number().int().min(0).max(1_000_000);
const languageSchema = z.enum(['en', 'hi']);

/** Registers a handler that rejects untrusted senders and invalid payloads (whitelist = this file). */
function handle<T>(
  channel: string,
  schema: z.ZodType<T> | null,
  fn: (payload: T) => unknown,
  appOrigin: string,
): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, raw: unknown) => {
    const win = getMainWindow();
    const trusted = isTrustedSender(
      {
        url: event.senderFrame?.url,
        isMainFrame: !!win && event.senderFrame === win.webContents.mainFrame,
        isMainWindow: !!win && event.sender === win.webContents,
      },
      appOrigin,
    );
    if (!trusted) {
      log.warn('rejected IPC from untrusted sender', channel, event.senderFrame?.url);
      throw new Error('forbidden');
    }
    if (!schema) return fn(undefined as T);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new Error('invalid payload');
    return fn(parsed.data);
  });
}

export function registerIpc(appOrigin: string, info: AppInfo): void {
  handle(
    IPC.appInfo,
    null,
    (): AppInfo & { update: ReturnType<typeof getUpdateStatus> } => ({
      ...info,
      update: getUpdateStatus(),
    }),
    appOrigin,
  );
  handle(IPC.notify, notifySchema, (p) => showNativeNotification(p), appOrigin);
  handle(
    IPC.setBadge,
    badgeSchema,
    (n) => {
      setUnreadBadge(n);
      return true;
    },
    appOrigin,
  );
  handle(
    IPC.setLanguage,
    languageSchema,
    (l) => {
      setLanguage(l);
      return true;
    },
    appOrigin,
  );
  handle(IPC.updateCheck, null, () => checkForUpdates(), appOrigin);
  handle(IPC.updateInstall, null, () => installUpdate(), appOrigin);
}
