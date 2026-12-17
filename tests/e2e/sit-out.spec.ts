import { expect, test } from '@playwright/test';
import { onboard } from './helpers.js';

test.use({ viewport: { width: 390, height: 844 } });

test('sit-out keeps the seat and survives refreshing the table', async ({ page }, info) => {
  await page.goto('/');
  await onboard(page, 'Avery', 'Practice with bots');
  const practice = page.getByRole('dialog', { name: 'Practice with bots' });
  await practice.getByLabel('Opponents').selectOption('2');
  await practice.getByRole('button', { name: 'Start practice' }).click();
  await page.getByRole('button', { name: 'Table menu' }).click();
  await page.getByRole('button', { name: 'Sit out next hand' }).click();
  await page.getByRole('button', { name: 'Table menu' }).click();
  await expect(page.getByRole('button', { name: 'Return next hand' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Table menu' }).click();
  await expect(page.getByRole('button', { name: 'Return next hand' })).toBeVisible();
  const screenshot = await page.screenshot({ path: info.outputPath('sit-out-mobile.png') });
  await info.attach('Sit-out on mobile', { body: screenshot, contentType: 'image/png' });
  await page.getByRole('button', { name: 'Return next hand' }).click();
  await page.getByRole('button', { name: 'Table menu' }).click();
  await expect(page.getByRole('button', { name: 'Sit out next hand' })).toBeVisible();
});
