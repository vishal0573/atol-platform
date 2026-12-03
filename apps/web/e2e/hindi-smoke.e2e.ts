import { expect, test } from '@playwright/test';
import { OPS_EXEC } from './support/constants';
import { signIn, text } from './support/helpers';

/** ATOL-433: language switch smoke test. Expected strings come from the locale files, so a missing translation fails. */
test('switching to Hindi translates navigation, the placement list, the form and the quote tab', async ({
  page,
}) => {
  await signIn(page, OPS_EXEC);
  await expect(
    page.getByRole('menuitem', { name: new RegExp(text('en', 'common', 'nav.placements')) }),
  ).toBeVisible();

  await page
    .getByRole('radiogroup', { name: text('en', 'common', 'common.language.switch_aria') })
    .getByText(text('hi', 'common', 'common.language.hi'), { exact: true })
    .click();
  const nav = (key: string) =>
    page.getByRole('menuitem', { name: new RegExp(text('hi', 'common', key)) });
  await expect(nav('nav.placements')).toBeVisible();
  await expect(nav('nav.overview')).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: new RegExp(text('en', 'common', 'nav.placements')) }),
  ).toHaveCount(0);

  // the choice survives a reload
  await page.reload();
  await expect(nav('nav.placements')).toBeVisible();

  await page
    .getByRole('menuitem', { name: new RegExp(text('hi', 'common', 'nav.placements')) })
    .click();
  await expect(
    page.getByText(text('hi', 'placements', 'plc.list.title'), { exact: true }).first(),
  ).toBeVisible();

  await page.goto('/placements/new');
  await expect(
    page.getByText(text('hi', 'placements', 'plc.form.title'), { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: text('hi', 'placements', 'plc.form.review') }),
  ).toBeVisible();
  await expect(
    page.getByText(text('hi', 'placements', 'plc.form.section_load'), { exact: true }),
  ).toBeVisible();

  // a seeded placement: the quote tab and grid headings are Hindi too
  await page.goto('/placements');
  await page.getByRole('link', { name: /^PLC-/ }).first().click();
  await expect(page.getByRole('tab', { name: text('hi', 'quotes', 'quotes.tab') })).toBeVisible();

  // back to English
  await page
    .getByRole('radiogroup', { name: text('hi', 'common', 'common.language.switch_aria') })
    .getByText(text('en', 'common', 'common.language.en'), { exact: true })
    .click();
  await expect(page.getByRole('tab', { name: text('en', 'quotes', 'quotes.tab') })).toBeVisible();
});
