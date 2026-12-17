import { expect, type Page } from '@playwright/test';

export async function onboard(page: Page, name: string, action: 'Create table' | 'Open invite' | 'Practice with bots') {
  await page.getByRole('button', {name: action, exact: action !== 'Practice with bots'}).click();
  const dialog = page.getByRole('dialog', {name: 'Set up your guest profile'});
  if (process.env.POKER_SCREENSHOTS && name === 'Avery' && [390,1440].includes(page.viewportSize()?.width ?? 0)) {
    await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/${page.viewportSize()?.width}-onboarding.png`, animations:'disabled'});
  }
  await dialog.getByLabel('Display name').fill(name);
  await dialog.getByRole('button', {name: 'Heart'}).click();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', {name: 'Continue'}).click();
  await expect(dialog).toHaveCount(0);
}

export async function createTable(page: Page, name: string) {
  await onboard(page, name, 'Create table');
  const create = page.getByRole('dialog', {name: 'Create a private table'});
  await create.getByLabel('Table name').fill('Friday Hold’em');
  await create.getByRole('button', {name: 'Create table'}).click();
  await expect(page.getByRole('heading', {name: 'Friday Hold’em'})).toBeVisible();
  return page.url();
}
