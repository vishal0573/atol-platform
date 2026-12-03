import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { E2E_DB_NAME, resolveE2eUrls } from './e2e-db';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Docker Desktop's localhost port relay can drop the first connection after idle: retry a few times. */
async function retry<T>(label: string, fn: () => Promise<T> | T, attempts = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts) throw e;
      console.warn(`e2e setup: ${label} failed (attempt ${i}/${attempts}), retrying`);
      await sleep(3000);
    }
  }
}

/** Creates the isolated e2e database if missing, applies migrations and seeds reference data. */
export default async function globalSetup(): Promise<void> {
  const { base, e2e } = resolveE2eUrls();
  await retry('create database', async () => {
    const admin = new PrismaClient({ datasourceUrl: base });
    try {
      const rows = await admin.$queryRaw<
        { n: number }[]
      >`SELECT 1 AS n FROM pg_database WHERE datname = ${E2E_DB_NAME}`;
      if (!rows.length) await admin.$executeRawUnsafe(`CREATE DATABASE "${E2E_DB_NAME}"`);
    } finally {
      await admin.$disconnect();
    }
  });
  const env = { ...process.env, DATABASE_URL: e2e, SHADOW_DATABASE_URL: e2e };
  await retry('migrate deploy', () =>
    execSync('pnpm exec prisma migrate deploy', { env, stdio: 'inherit' }),
  );
  await retry('seed', () => execSync('pnpm exec tsx prisma/seed.ts', { env, stdio: 'inherit' }));
}
