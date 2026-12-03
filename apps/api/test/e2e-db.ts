/** Resolves the isolated e2e database URLs (never the dev `atol` database). */
export const E2E_DB_NAME = process.env['E2E_DB_NAME'] ?? 'atol_e2e';

function swapDb(url: string, db: string): string {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
}

/** Loads apps/api/.env (without overriding the shell) and returns the DATABASE_URL pointing at the e2e DB. */
export function resolveE2eUrls(): { base: string; e2e: string; ro?: string } {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* env already provided by the shell / CI */
  }
  const base = process.env['DATABASE_URL'];
  if (!base) throw new Error('DATABASE_URL is required to run the e2e suite');
  const ro = process.env['DATABASE_URL_RO'];
  return { base, e2e: swapDb(base, E2E_DB_NAME), ro: ro ? swapDb(ro, E2E_DB_NAME) : undefined };
}
