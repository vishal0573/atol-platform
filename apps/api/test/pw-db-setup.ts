/**
 * Recreates the dedicated Playwright database (default `atol_pw`) from scratch: drop, create, migrate, seed. Used by
 * `pnpm e2e:web` in apps/web so every browser run starts from the same data. Reuses the API e2e set-up (global-setup.ts).
 *   pnpm --filter @atol/api exec tsx test/pw-db-setup.ts
 */
process.env['E2E_DB_NAME'] ??= 'atol_pw';

async function main(): Promise<void> {
  const { E2E_DB_NAME, resolveE2eUrls } = await import('./e2e-db');
  // never touch the dev database or the API e2e one
  if (!/^atol_pw/.test(E2E_DB_NAME)) throw new Error(`refusing to reset database "${E2E_DB_NAME}"`);
  const { PrismaClient } = await import('@prisma/client');
  const { base } = resolveE2eUrls();
  const admin = new PrismaClient({ datasourceUrl: base });
  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${E2E_DB_NAME}" WITH (FORCE)`);
  } finally {
    await admin.$disconnect();
  }
  const { default: globalSetup } = await import('./global-setup');
  await globalSetup();
  console.log(`e2e database "${E2E_DB_NAME}" is ready`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
