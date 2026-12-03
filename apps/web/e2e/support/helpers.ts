import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { WEB_URL } from './constants';

/** Signs in through the login form and waits for the dashboard. */
export async function signIn(
  page: Page,
  creds: { identifier: string; password: string },
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email or mobile number').fill(creds.identifier);
  await page.getByLabel('Password').fill(creds.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${WEB_URL}/`);
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
}

/**
 * Chooses an option of an Ant Design search select: type to search, then click the option by its visible label.
 * (antd also renders a hidden accessibility copy of every option, so the visible one is found by its title.)
 */
export async function pickFromSelect(
  page: Page,
  combobox: Locator,
  search: string,
  optionLabel: string,
): Promise<void> {
  await combobox.click();
  await combobox.fill(search);
  await page.getByTitle(optionLabel, { exact: true }).click();
}

/** The calendar day `daysAhead` days from now in the branch time zone, as `YYYY-MM-DD` (the antd calendar cell title). */
export function isoDayAhead(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

const LOCALES = path.resolve(import.meta.dirname, '../../src/locales');

/** A string from the app's own locale files, so the tests follow the translations instead of copying them. */
export function text(lang: 'en' | 'hi', ns: string, key: string): string {
  const json = JSON.parse(readFileSync(path.join(LOCALES, lang, `${ns}.json`), 'utf8')) as unknown;
  const hit = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], json);
  if (typeof hit !== 'string') throw new Error(`missing ${lang}/${ns}.json: ${key}`);
  return hit;
}
