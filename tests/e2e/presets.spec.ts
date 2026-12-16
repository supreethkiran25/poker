import { expect, test } from '@playwright/test';
import { onboard } from './helpers.js';

test('guest can save and reuse a table preset after a reload', async ({ page }, info) => {
  await page.goto('/');
  await onboard(page, 'Avery', 'Create table');
  const form = page.getByRole('dialog', { name: 'Create a private table' });
  await form.getByLabel('Seats', { exact: true }).selectOption('4');
  await form.getByLabel('Starting stack').fill('15000');
  await form.getByText('Table presets', { exact: true }).click();
  await form.getByLabel('Preset name').fill('Friday');
  await form.getByRole('button', { name: 'Save preset' }).click();
  await expect(form.getByLabel('Saved preset')).toHaveValue('Friday');
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Tables', exact: true }).click();
  await page.getByRole('button', { name: 'Table presets', exact: true }).click();
  await form.getByLabel('Saved preset').selectOption('Friday');
  await expect(form.getByLabel('Seats', { exact: true })).toHaveValue('4');
  await expect(form.getByLabel('Starting stack')).toHaveValue('15000');
  await page.screenshot({ path: info.outputPath('table-presets.png') });
  await form.getByRole('button', { name: 'Delete preset' }).click();
  await expect(form.getByRole('option', { name: 'Friday' })).toHaveCount(0);
});
