import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('lessons resume and launch a real engine practice hand', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Learn Hold’em' }).click();
  const profile = page.getByRole('dialog', { name: 'Set up your guest profile' });
  await profile.getByLabel('Display name').fill('Avery');
  await profile.getByRole('checkbox').check();
  await profile.getByRole('button', { name: 'Continue' }).click();
  const tutorial = page.getByRole('dialog', { name: 'Learn Hold’em' });
  await tutorial.getByRole('button', { name: 'At showdown' }).click();
  await expect(tutorial.getByRole('button', { name: 'Next lesson' })).toBeDisabled();
  await tutorial.getByRole('button', { name: 'On the flop' }).click();
  await tutorial.getByRole('button', { name: 'Next lesson' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Learn Hold’em' }).click();
  await expect(tutorial.getByRole('heading', { name: 'Betting actions' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('tutorial-mobile.png'), animations: 'disabled' });
  await tutorial.getByRole('button', { name: 'Start guided practice' }).click();
  await page.getByRole('button', { name: 'Table menu' }).click();
  await page.getByRole('button', { name: 'Practice guide' }).click();
  await expect(page.getByRole('dialog', { name: 'Practice guide' }).getByText(/blinds are already/)).toBeVisible();
});
