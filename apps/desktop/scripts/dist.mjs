// Usage: node scripts/dist.mjs <stable|staging>. Builds main/preload + web, then the per-user NSIS installer.
// staging builds get a "-staging.<n>" pre-release suffix, which is how the app picks its channel.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const channel = process.argv[2] === 'staging' ? 'staging' : 'stable';
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run('pnpm', ['build']);
run('pnpm', ['build:web']);
const args = ['--win', 'nsis', '--publish', 'never'];
if (channel === 'staging') {
  const n = process.env.STAGING_BUILD ?? '1';
  args.push(`-c.extraMetadata.version=${version.split('-')[0]}-staging.${n}`);
  args.push('-c.directories.output=release/staging');
} else {
  args.push('-c.directories.output=release/stable');
}
run('pnpm', ['exec', 'electron-builder', ...args]);
