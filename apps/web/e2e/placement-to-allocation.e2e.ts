import { expect, test, type Page } from '@playwright/test';
import { BRANCH_MANAGER, OPS_EXEC } from './support/constants';
import { isoDayAhead, pickFromSelect, signIn } from './support/helpers';

/**
 * ATOL-433 critical flow (UAT-M4-01, UAT-M6-02, UAT-M9-01, M6 selection): the Mumbai Operations Executive posts a
 * placement to brokers, enters two phoned rates on their behalf, the Branch Manager sees both on the grid against the
 * benchmark and selects the lower one, which writes the allocation line.
 *
 * Seed facts it relies on (apps/api/prisma/seed-*.ts): client DEMO-C1, route Mumbai-Pune, vehicle type 14ft with
 * placement history 17,000 / 16,500 / 18,000 (last placed rate Rs 17,000), brokers Maa Durga Logistics and Ganpati
 * Freight Agency matched on that route, and one similar demo placement that triggers the duplicate confirmation.
 */
const LOWER = {
  broker: 'Ganpati Freight Agency',
  search: 'Ganpati',
  rate: 16800,
  rateText: '₹16,800',
};
const HIGHER = {
  broker: 'Maa Durga Logistics',
  search: 'Maa Durga',
  rate: 18500,
  rateText: '₹18,500',
};

async function enterRate(page: Page, who: typeof LOWER): Promise<void> {
  await page
    .getByRole('tabpanel', { name: 'Quotes' })
    .getByRole('button', { name: 'Enter rate' })
    .first()
    .click();
  const drawer = page.getByRole('dialog', { name: 'Enter a rate for a broker' });
  const broker = drawer.getByRole('combobox', { name: 'Broker' });
  await pickFromSelect(page, broker, who.search, who.broker);
  await drawer.getByRole('spinbutton', { name: 'Rate per vehicle' }).fill(String(who.rate));
  await drawer.getByRole('button', { name: 'Save rate' }).click();
  await expect(page.getByText(`Rate saved for ${who.broker}.`)).toBeVisible();
  await expect(drawer).toBeHidden();
}

test('post a placement, enter two broker quotes, select the lower one', async ({
  page,
  browser,
}) => {
  await test.step('Operations Executive signs in', async () => {
    await signIn(page, OPS_EXEC);
  });

  let placementNo = '';
  await test.step('post a placement for 1 x 14ft Mumbai to Pune', async () => {
    await page.goto('/placements/new');
    await expect(
      page
        .getByRole('heading', { name: 'Post placement' })
        .or(page.getByText('Post placement').first()),
    ).toBeVisible();
    await pickFromSelect(
      page,
      page.getByRole('combobox', { name: 'Client' }),
      'DEMO-C1',
      'Shree Ganesh Industries (DEMO-C1)',
    );
    // the route pickers have no accessible name yet: find them through their visible "From" / "To" captions
    const from = page.getByText('From', { exact: true }).locator('..').getByRole('combobox');
    await pickFromSelect(page, from, 'Mumbai', 'Mumbai, Maharashtra');
    const to = page.getByText('To', { exact: true }).locator('..').getByRole('combobox');
    await pickFromSelect(page, to, 'Pune', 'Pune, Maharashtra');
    await expect(page.getByText('Route found, 150 km')).toBeVisible();
    await pickFromSelect(
      page,
      page.getByRole('combobox', { name: 'Vehicle type' }),
      '14ft',
      '14ft',
    );
    // reporting time: the day after tomorrow (the antd calendar cell is titled with the ISO date)
    await page.getByRole('textbox', { name: 'Reporting time' }).click();
    await page.getByTitle(isoDayAhead(2), { exact: true }).click();
    await page.getByRole('textbox', { name: 'Remarks' }).click(); // closes the picker, keeps the value
    await page.getByRole('textbox', { name: 'Loading point', exact: true }).fill('Andheri');
    await page.getByRole('textbox', { name: 'Unloading point' }).fill('Hinjewadi');
    await page.getByRole('button', { name: 'Next: choose who gets it' }).click();

    // recipients: both brokers are listed before anything is sent
    await expect(page.getByText('Who gets this placement')).toBeVisible();
    await expect(page.getByText(HIGHER.broker, { exact: true })).toBeVisible();
    await expect(page.getByText(LOWER.broker, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Send to these people' }).click();

    // a similar demo placement exists: the duplicate guard asks for a reason
    const confirm = page.getByRole('dialog', { name: 'Please confirm' });
    await confirm.getByRole('textbox').fill('Second load for the same client');
    await confirm.getByRole('button', { name: 'Post anyway' }).click();

    await expect(page).toHaveURL(/\/placements\/[0-9a-f-]{36}$/);
    const toast = page.getByText(/^Placement PLC-\d{4}-\d+ sent\.$/);
    await expect(toast).toBeVisible();
    placementNo = (await toast.innerText()).replace(/^Placement (\S+) sent\.$/, '$1');
    await expect(page.getByText(placementNo, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Posted', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('img', { name: '0 confirmed, 0 selected, 1 pending of 1 required' }),
    ).toBeVisible();
  });
  const placementUrl = page.url();

  await test.step('enter both phoned rates on behalf of the brokers', async () => {
    const grid = page.getByRole('tabpanel', { name: 'Quotes' });
    await expect(grid.getByText('No quotes yet.')).toBeVisible();
    await enterRate(page, HIGHER);
    await enterRate(page, LOWER);
  });

  await test.step('the quote grid shows both quotes with the benchmark', async () => {
    const grid = page.getByRole('tabpanel', { name: 'Quotes' });
    await expect(grid.getByText('2 quotes')).toBeVisible();
    await expect(grid.getByText('Lowest quote').locator('..')).toContainText(LOWER.rateText);
    // benchmark tiles from the seeded rate history
    await expect(grid.getByText('Last placed rate').locator('..')).toContainText('₹17,000');
    const lowRow = grid.getByRole('row', { name: new RegExp(LOWER.broker) });
    const highRow = grid.getByRole('row', { name: new RegExp(HIGHER.broker) });
    await expect(lowRow).toContainText(LOWER.rateText);
    await expect(lowRow).toContainText('-1.2%');
    await expect(lowRow).toContainText('Within benchmark');
    await expect(highRow).toContainText(HIGHER.rateText);
    await expect(highRow).toContainText('+8.8%');
    await expect(highRow).toContainText('Slightly high');
  });

  await test.step('the Branch Manager selects the lower quote', async () => {
    const manager = await (await browser.newContext()).newPage();
    try {
      await signIn(manager, BRANCH_MANAGER);
      await manager.goto(placementUrl);
      const grid = manager.getByRole('tabpanel', { name: 'Quotes' });
      // the executive can only enter rates; selecting is the manager's action
      await expect(
        page
          .getByRole('row', { name: new RegExp(LOWER.broker) })
          .getByRole('button', { name: /^Select/ }),
      ).toHaveCount(0);
      await grid
        .getByRole('row', { name: new RegExp(LOWER.broker) })
        .getByRole('button', { name: /Select/ })
        .click();
      const dialog = manager.getByRole('dialog', { name: 'Select this quote' });
      await expect(dialog).toContainText(LOWER.rateText);
      await dialog.getByRole('button', { name: 'Select broker' }).click();
      await expect(manager.getByText(`${LOWER.broker} selected.`)).toBeVisible();

      // the allocation line is written: one vehicle from the lower broker at the quoted rate, awaiting details
      const vehicles = manager.getByRole('row', {
        name: new RegExp(`${LOWER.broker}.*Selected \\(vehicle details awaited\\)`),
      });
      await expect(vehicles).toHaveCount(1);
      await expect(vehicles).toContainText(LOWER.rateText);
      await expect(
        manager.getByRole('img', { name: '0 confirmed, 1 selected, 0 pending of 1 required' }),
      ).toBeVisible();
      // the grid marks the choice and keeps the other quote as not selected
      await expect(
        grid
          .getByRole('row', { name: new RegExp(LOWER.broker) })
          .getByText('Selected', { exact: true }),
      ).toBeVisible();
      await expect(
        grid.getByRole('row', { name: new RegExp(HIGHER.broker) }).getByText('Not selected'),
      ).toBeVisible();
    } finally {
      await manager.context().close();
    }
  });

  await test.step('the executive sees the same allocation after a refresh', async () => {
    await page.reload();
    await expect(
      page.getByRole('row', {
        name: new RegExp(`${LOWER.broker}.*Selected \\(vehicle details awaited\\)`),
      }),
    ).toHaveCount(1);
  });
});
