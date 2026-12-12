// Copies and resizes the brand pack in assets/brand/generated/ into every place the apps read images from.
// Re-run after the brand pack changes:  node scripts/brand/apply-brand-assets.mjs
// Uses sharp from the desktop app's dependencies (no extra package).
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sharp = createRequire(join(root, 'apps/desktop/package.json'))('sharp');
const src = (p) => join(root, 'assets/brand/generated', p);
const out = async (p) => {
  const file = join(root, p);
  await mkdir(dirname(file), { recursive: true });
  return file;
};
const copy = async (from, to) => copyFile(src(from), await out(to));
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** Full logo centred on a transparent square: the login screens show it in a square box. */
async function squareLogo(size) {
  const inner = Math.round(size * 0.96);
  const logo = await sharp(src('logos/atol-full.png'))
    .resize(inner, inner, { fit: 'inside', kernel: 'lanczos3' })
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: CLEAR } })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toBuffer();
}

/** Same shape in plain white (Android notification and themed icons only use the alpha channel). */
async function whiteSilhouette(file, size) {
  const alpha = await sharp(src(file))
    .resize(size, size, { kernel: 'lanczos3' })
    .ensureAlpha()
    .extractChannel('alpha')
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 3, background: WHITE } })
    .joinChannel(alpha)
    .png()
    .toBuffer();
}

const png = async (input, size, to, opts = {}) =>
  sharp(input)
    .resize(size, size, { kernel: 'lanczos3' })
    .flatten(opts.opaque ? { background: '#ffffff' } : false)
    .png()
    .toFile(await out(to));

// ---------------------------------------------------------------- web
const square = await squareLogo(512);
await writeFile(await out('apps/web/public/atol-logo.png'), square);
await copy('web/favicon.ico', 'apps/web/public/favicon.ico');
await copy('web/icon.svg', 'apps/web/public/favicon.svg');
await copy('web/icon-180.png', 'apps/web/public/apple-touch-icon.png');
await copy('web/icon-192.png', 'apps/web/public/icon-192.png');
await copy('web/icon-512.png', 'apps/web/public/icon-512.png');
await copy('web/icon-maskable-512.png', 'apps/web/public/icon-maskable-512.png');
await copy('logos/atol-mark.svg', 'apps/web/public/atol-mark.svg');
await copy(
  'illustrations/truck-on-road.svg',
  'apps/web/src/assets/illustrations/truck-on-road.svg',
);
await copy(
  'illustrations/all-caught-up.svg',
  'apps/web/src/assets/illustrations/all-caught-up.svg',
);
for (const v of ['container', 'open', 'tanker', 'trailer'])
  await copy(`vehicles/${v}.svg`, `apps/web/src/assets/vehicles/${v}.svg`);

// ---------------------------------------------------------------- desktop (Windows)
await copy('windows/icon.ico', 'apps/desktop/resources/icons/icon.ico');
await copy('windows/icon.png', 'apps/desktop/resources/icon.png');
await copy('windows/tray-16.png', 'apps/desktop/resources/tray-16.png');
await copy('windows/tray-32.png', 'apps/desktop/resources/tray-32.png');
await copy('windows/installer-header.bmp', 'apps/desktop/resources/installerHeader.bmp');
await copy('windows/installer-sidebar.bmp', 'apps/desktop/resources/installerSidebar.bmp');

// ---------------------------------------------------------------- mobile: in-app logo
await writeFile(await out('apps/mobile/assets/brand/atol-logo.png'), await squareLogo(384)); // 96 dp at 4x

// ---------------------------------------------------------------- Android
const android = 'apps/mobile/android/app/src';
const LAUNCHER = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const ADAPTIVE = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
const NOTIFY = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;
const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`;
for (const flavor of ['partner', 'team', 'management']) {
  const res = `${android}/${flavor}/res`;
  for (const [d, s] of Object.entries(LAUNCHER))
    await png(src(`app-icons/${flavor}.png`), s, `${res}/mipmap-${d}/ic_launcher.png`);
  for (const [d, s] of Object.entries(ADAPTIVE)) {
    await png(
      src(`app-icons/${flavor}-adaptive.png`),
      s,
      `${res}/drawable-${d}/ic_launcher_foreground.png`,
    );
    await writeFile(
      await out(`${res}/drawable-${d}/ic_launcher_monochrome.png`),
      await whiteSilhouette(`app-icons/${flavor}-adaptive.png`, s),
    );
  }
  await writeFile(await out(`${res}/mipmap-anydpi-v26/ic_launcher.xml`), adaptiveXml);
  await writeFile(await out(`${res}/values/ic_launcher_background.xml`), colorsXml);
}
// main/: plain mark (used by any build without a flavor), notification icon, splash image
const main = `${android}/main/res`;
for (const [d, s] of Object.entries(LAUNCHER))
  await png(src('logos/atol-mark.png'), s, `${main}/mipmap-${d}/ic_launcher.png`);
for (const [d, s] of Object.entries(NOTIFY))
  await writeFile(
    await out(`${main}/drawable-${d}/ic_stat_atol.png`),
    await whiteSilhouette('logos/atol-mark-white.png', s),
  );
await sharp(src('splash/mark.png'))
  .resize(576, 576, { kernel: 'lanczos3' }) // 144 dp at xxxhdpi
  .png()
  .toFile(await out(`${main}/drawable-xxxhdpi/splash_mark.png`));
const launchXml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Launch screen: white with the ATOL mark (scripts/brand/apply-brand-assets.mjs) -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@android:color/white" />
    <item>
        <bitmap
            android:gravity="center"
            android:src="@drawable/splash_mark" />
    </item>
</layer-list>
`;
await writeFile(await out(`${main}/drawable/launch_background.xml`), launchXml);
await writeFile(await out(`${main}/drawable-v21/launch_background.xml`), launchXml);

// ---------------------------------------------------------------- iOS (single scheme until the flavors are made on a Mac)
const appIcon = 'apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset';
const contents = JSON.parse(await readFile(join(root, appIcon, 'Contents.json'), 'utf8'));
for (const img of contents.images) {
  if (!img.filename) continue;
  const px = Math.round(parseFloat(img.size) * parseFloat(img.scale));
  // App Store icons must be opaque (no alpha); iOS rounds the corners itself.
  await sharp(src('logos/atol-mark.png'))
    .resize(Math.round(px * 0.8), Math.round(px * 0.8), { kernel: 'lanczos3' })
    .extend({
      top: Math.floor(px * 0.1),
      bottom: px - Math.round(px * 0.8) - Math.floor(px * 0.1),
      left: Math.floor(px * 0.1),
      right: px - Math.round(px * 0.8) - Math.floor(px * 0.1),
      background: WHITE,
    })
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .png()
    .toFile(await out(`${appIcon}/${img.filename}`));
}
const launch = 'apps/mobile/ios/Runner/Assets.xcassets/LaunchImage.imageset';
for (const [name, s] of [
  ['LaunchImage.png', 144],
  ['LaunchImage@2x.png', 288],
  ['LaunchImage@3x.png', 432],
])
  await png(src('splash/mark.png'), s, `${launch}/${name}`);

console.log('brand assets applied');
