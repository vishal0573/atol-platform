import { nativeImage } from 'electron';
import { tr } from './i18n';
import { refreshTray } from './tray';
import { getMainWindow, resourcePath } from './window';

/** Unread count -> Windows taskbar overlay (red disc, 9+ cap) and the tray menu/tooltip. */
export function setUnreadBadge(count: number): void {
  const n = Math.max(0, Math.min(Math.floor(count), 9999));
  refreshTray({ unread: n });
  const win = getMainWindow();
  if (!win) return;
  if (n === 0) {
    win.setOverlayIcon(null, '');
    return;
  }
  const file = n > 9 ? 'overlay-9plus.png' : `overlay-${n}.png`;
  win.setOverlayIcon(nativeImage.createFromPath(resourcePath(file)), tr('badgeAlt', { count: n }));
}
