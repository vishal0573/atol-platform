import { powerMonitor } from 'electron';
import { IPC } from '../shared';
import { getMainWindow } from './window';

export const IDLE_REPORT_MS = 15_000;

interface Deps {
  idleSeconds: () => number;
  send: (seconds: number) => void;
  setTimer?: typeof setInterval;
}

/**
 * Reports the OS idle time to the web app every 15 s (architecture doc 10 s10.3 `power:idle`). The web
 * app compares it with the idle limit, so a locked or sleeping PC still signs the user out on time.
 * Returns a stop function.
 */
export function startIdleReporter(
  deps: Deps = {
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    send: (s) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) win.webContents.send(IPC.idle, s);
    },
  },
): () => void {
  const timer = (deps.setTimer ?? setInterval)(() => deps.send(deps.idleSeconds()), IDLE_REPORT_MS);
  return () => clearInterval(timer);
}
