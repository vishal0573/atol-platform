/**
 * Starts the built API (apps/api/dist) against the dedicated Playwright database on its own port, in this process
 * (so Playwright's webServer stops it cleanly). Build first: `pnpm --filter @atol/api exec nest build`.
 * Reads apps/api/.env for secrets and swaps only the database name, port and queue prefix.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(here, '../../../api');
const main = path.join(apiDir, 'dist', 'main.js');
if (!existsSync(main))
  throw new Error('apps/api/dist is missing: run `pnpm --filter @atol/api exec nest build`');

process.chdir(apiDir);
try {
  process.loadEnvFile('.env'); // does not override variables already set by the shell / CI
} catch {
  /* CI provides the environment */
}

const swapDb = (url, db) => {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
};
const db = process.env.E2E_DB_NAME ?? 'atol_pw';
const apiPort = process.env.E2E_API_PORT ?? '3100';
const webPort = process.env.E2E_WEB_PORT ?? '5273';
process.env.DATABASE_URL = swapDb(process.env.DATABASE_URL, db);
if (process.env.DATABASE_URL_RO)
  process.env.DATABASE_URL_RO = swapDb(process.env.DATABASE_URL_RO, db);
if (process.env.SHADOW_DATABASE_URL)
  process.env.SHADOW_DATABASE_URL = swapDb(process.env.SHADOW_DATABASE_URL, db);
process.env.PORT = apiPort;
process.env.API_BASE_URL = `http://localhost:${apiPort}`;
process.env.APP_BASE_URL = `http://localhost:${webPort}`;
process.env.CORS_ORIGINS = `http://localhost:${webPort}`;
// a dev API sharing Redis must not consume this run's queues, and the browser tests sign in often from one IP
process.env.BULL_PREFIX = process.env.E2E_BULL_PREFIX ?? 'atol-pw';
process.env.THROTTLE_LOGIN_PER_MIN = '1000';
process.env.THROTTLE_DEFAULT_PER_MIN = '5000';
// providers stay mocked
process.env.WHATSAPP_ENABLED = 'false';
process.env.SMS_ENABLED = 'false';
process.env.PUSH_ENABLED = 'false';
process.env.AI_ENABLED = 'false';
process.env.ZOHO_ENABLED = 'false';
process.env.LOG_LEVEL = process.env.E2E_LOG ?? 'warn';

await import(pathToFileURL(main).href);
