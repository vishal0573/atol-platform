// Generates every icon the desktop app needs from assets/brand/atol-logo.png.
//  - sharp: upscale/resize + render the unread-count overlay badges from SVG
//  - icon-gen: multi-size Windows .ico (16..256) and the PNG set
// Output goes to resources/ (committed, so builds do not need to regenerate).
// NOTE: the brand PNG is 128px; ask for a vector/1024px master to get crisp large icons.
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import icongen from 'icon-gen';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const logo = join(root, '../../assets/brand/atol-logo.png');
const res = join(root, 'resources');
const icons = join(res, 'icons');
await mkdir(icons, { recursive: true });

const master = join(res, 'icon.png');
await sharp(logo)
  .resize(1024, 1024, { fit: 'contain', background: '#ffffff', kernel: 'lanczos3' })
  .png()
  .toFile(master);

await icongen(master, icons, {
  report: false,
  ico: { name: 'icon', sizes: [16, 24, 32, 48, 64, 128, 256] },
  favicon: false,
  png: { name: 'icon', sizes: [32, 64, 128, 256, 512] },
});

for (const s of [16, 32]) {
  await sharp(logo)
    .resize(s, s, { fit: 'contain', background: '#ffffff' })
    .png()
    .toFile(join(res, `tray-${s}.png`));
}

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
