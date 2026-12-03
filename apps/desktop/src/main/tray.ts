import { app, Menu, nativeImage, Tray } from 'electron';
import { join } from 'node:path';
import { showMainWindow } from './window';

let tray: Tray | null = null;

/** Tray icon (ATOL logo) with Open / Quit. */
export function createTray(): Tray {
  const icon = nativeImage
    .createFromPath(join(__dirname, '../../resources/icon.png'))
    .resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('ATOL');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open ATOL', click: showMainWindow },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]),
  );
  tray.on('click', showMainWindow);
  return tray;
}
