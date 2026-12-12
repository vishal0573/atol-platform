import { expect, test } from '@playwright/test';
import { OPS_EXEC } from './support/constants';
import { signIn, text } from './support/helpers';

/** Smoke: a business user without the roles permission sees the 403 page, not the screen. */
test('an operations executive cannot open the roles admin screen', async ({ page }) => {
  await signIn(page, OPS_EXEC);

  await page.goto('/admin/roles');
  await expect(page.getByText(text('en', 'state', 'state.permission.title'))).toBeVisible();
  await expect(
    page.getByRole('link', { name: text('en', 'common', 'common.button.back_home') }),
  ).toBeVisible();
});
