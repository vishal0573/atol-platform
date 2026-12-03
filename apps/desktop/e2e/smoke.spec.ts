import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Launches the built shell (out/) against the bundled web build (resources/web, `pnpm build:web`).
test('loads the web bundle with a locked-down renderer', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'atol-e2e-'));
  const app = await electron.launch({
    args: ['.', `--user-data-dir=${userData}`],
    cwd: join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', DESKTOP_APP_URL: '' },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('#root > *').first()).toBeAttached(); // React actually rendered
    expect(page.url().startsWith('atol://app/')).toBe(true);
    await expect(page).toHaveTitle(/ATOL/);

    // Renderer is isolated: no Node, no require, only the typed bridge.
    const probe = await page.evaluate(() => ({
      require: typeof (window as unknown as { require?: unknown }).require,
      process: typeof (window as unknown as { process?: unknown }).process,
      bridgeKeys: Object.keys(
        (window as unknown as { atolDesktop?: object }).atolDesktop ?? {},
      ).sort(),
    }));
    expect(probe.require).toBe('undefined');
    expect(probe.process).toBe('undefined');
    expect(probe.bridgeKeys).toEqual(
      [
        'appVersion',
        'channel',
        'notify',
        'onNotificationClick',
        'platform',
        'setBadge',
        'setLanguage',
        'socketUrl',
        'update',
      ].sort(),
    );

    // Main-process view of the window's webPreferences.
    const prefs = await app.evaluate(({ BrowserWindow }) => {
      const wc = BrowserWindow.getAllWindows()[0]!.webContents;
      const p = (
        wc as unknown as { getLastWebPreferences(): Record<string, unknown> }
      ).getLastWebPreferences();
      return {
        nodeIntegration: p.nodeIntegration,
        contextIsolation: p.contextIsolation,
        sandbox: p.sandbox,
        webSecurity: p.webSecurity,
      };
    });
    expect(prefs).toEqual({
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    });

    // Navigation away from the app origin is blocked.
    await page.evaluate(() => {
      window.location.href = 'https://example.invalid/';
    });
    await page.waitForTimeout(500);
    expect(page.url().startsWith('atol://app/')).toBe(true);
  } finally {
    await app.close();
  }
});
