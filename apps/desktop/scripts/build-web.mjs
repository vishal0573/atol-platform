// Builds apps/web and copies dist -> resources/web (served by the atol:// protocol, packaged as app resources).
// The web build keeps its relative API base (/api/v1); the desktop protocol proxies it to the channel API.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const webDir = join(root, '../web');
if (!process.env.SKIP_WEB_BUILD) {
  const r = spawnSync('pnpm', ['build'], { cwd: webDir, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const dist = join(webDir, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('apps/web/dist/index.html missing');
const out = join(root, 'resources/web');
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true, filter: (src) => !src.endsWith('.map') });
console.log('web build copied to', out);
