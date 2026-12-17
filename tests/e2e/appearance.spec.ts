import { expect, test } from '@playwright/test';

test('guest appearance persists after reload and applies to the table', async ({ page }, info) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  const profile = page.getByRole('dialog', { name: 'Set up your guest profile' });
  await profile.getByLabel('Display name').fill('Avery');
  await profile.getByRole('checkbox').check();
  await profile.getByRole('button', { name: 'Continue' }).click();
  const settings = page.getByRole('dialog', { name: 'Appearance' });
  await settings.getByLabel('Table felt').selectOption('midnight');
  await settings.getByLabel('Card back').selectOption('lattice');
  await settings.getByLabel('Four-color suits').check();
  await settings.getByLabel('Larger cards').check();
  await settings.getByLabel('Reduce motion').check();
  await page.screenshot({ path: info.outputPath('appearance-mobile.png'), animations: 'disabled' });
  await settings.getByRole('button', { name: 'Save appearance' }).click();
  await expect(settings).toHaveCount(0);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-felt', 'midnight');
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  await page.getByRole('navigation').getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Practice with bots' }).click();
  const practice = page.getByRole('dialog', { name: 'Practice with bots' });
  await practice.getByLabel('Opponents').selectOption('1');
  await practice.getByRole('button', { name: 'Start practice' }).click();
  await expect(page.locator('main[aria-label="Poker table"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-felt', 'midnight');
});
