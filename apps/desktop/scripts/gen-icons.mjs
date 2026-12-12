// Desktop icons. The app icon, .ico, tray icons and installer images come from the brand pack
// (assets/brand/generated/windows, placed by scripts/brand/apply-brand-assets.mjs); this script copies them and
// renders the unread-count overlay badges. Output goes to resources/ (committed, so builds do not need to regenerate).
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const brand = join(root, '../../assets/brand/generated/windows');
const res = join(root, 'resources');
await mkdir(join(res, 'icons'), { recursive: true });
await copyFile(join(brand, 'icon.ico'), join(res, 'icons/icon.ico'));
await copyFile(join(brand, 'icon.png'), join(res, 'icon.png'));
await copyFile(join(brand, 'tray-16.png'), join(res, 'tray-16.png'));
await copyFile(join(brand, 'tray-32.png'), join(res, 'tray-32.png'));
await copyFile(join(brand, 'installer-header.bmp'), join(res, 'installerHeader.bmp'));
await copyFile(join(brand, 'installer-sidebar.bmp'), join(res, 'installerSidebar.bmp'));

// Taskbar overlay badges (Windows setOverlayIcon): red disc with the count, 9+ above nine.
const badge = (label) => {
  const size = 32;
  const fs = label.length > 1 ? 15 : 20;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<circle cx="16" cy="16" r="15" fill="#C62828" stroke="#ffffff" stroke-width="2"/>` +
      `<text x="16" y="${label.length > 1 ? 21.5 : 23}" font-family="Arial, Helvetica, sans-serif" font-weight="700" ` +
      `font-size="${fs}" fill="#ffffff" text-anchor="middle">${label}</text></svg>`,
  );
};
for (const label of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '9+']) {
  await sharp(badge(label))
    .png()
    .toFile(join(res, `overlay-${label === '9+' ? '9plus' : label}.png`));
}
console.log('icons generated in', res);
