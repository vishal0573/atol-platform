import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import {
  E2E_API_PORT,
  E2E_BULL_PREFIX,
  E2E_DB,
  E2E_WEB_PORT,
  WEB_URL,
} from './e2e/support/constants';

/**
 * Browser e2e (ATOL-433). `pnpm e2e:web` resets the dedicated database (`atol_pw`) and runs this config; the servers
 * below are started by Playwright itself on their own ports, so a running dev API (3000) / web (5173) is not touched.
 * Chromium only. Install once: PLAYWRIGHT_BROWSERS_PATH=D:/DevCache/ms-playwright pnpm --filter @atol/web e2e:install
 * Needs: Postgres and Redis (docker compose up) and a built API (`pnpm --filter @atol/api exec nest build`).
 */
const apiUrl = `http://localhost:${E2E_API_PORT}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: './e2e/.results',
  fullyParallel: false,
  workers: 1, // one shared database: the flows run one after the other
  retries: process.env['CI'] ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI']
    ? [['list'], ['html', { open: 'never', outputFolder: './e2e/.report' }]]
    : [['list']],
  use: {
    baseURL: WEB_URL,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1366, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
  ],
  webServer: [
    {
      command: 'node e2e/support/start-api.mjs',
      url: `${apiUrl}/api/v1/health`,
      cwd: import.meta.dirname,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        E2E_DB_NAME: E2E_DB,
        E2E_API_PORT: String(E2E_API_PORT),
        E2E_WEB_PORT: String(E2E_WEB_PORT),
        E2E_BULL_PREFIX,
      },
    },
    {
      command: `pnpm exec vite --port ${E2E_WEB_PORT} --strictPort`,
      url: `${WEB_URL}/login`,
      cwd: path.resolve(import.meta.dirname),
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'ignore' /* vite logs harmless websocket-proxy resets when a page closes */,
      env: { VITE_API_PROXY_TARGET: apiUrl },
    },
  ],
});
