import { expect, test } from '@playwright/test';
import { onboard } from './helpers.js';

test('a completed hand can be replayed from Activity', async ({ page }, testInfo) => {
  await page.goto('/');
  await onboard(page, 'Avery', 'Practice with bots');
  const practice = page.getByRole('dialog', { name: 'Practice with bots' });
  await practice.getByLabel('Opponents').selectOption('1');
  await practice.getByRole('button', { name: 'Start practice' }).click();
  const finished = page.getByText('Hand 1 complete', { exact: true });
  const fold = page.getByRole('button', { name: 'Fold', exact: true });
  await expect(fold.or(finished).first()).toBeVisible();
  if (await fold.isVisible()) await fold.click();
  await expect(finished).toBeVisible();
  await page.getByRole('button', { name: 'Back to lobby screens' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Activity' }).click();
  await page.getByRole('button', { name: 'Replay hand 1' }).click();
  const replay = page.getByRole('dialog', { name: 'Hand 1 replay' });
  await expect(replay.getByRole('heading', { name: 'Pre-flop' })).toBeVisible();
  await replay.getByRole('button', { name: 'Next step' }).click();
  await expect(replay.getByText(/^Step 2 of /)).toBeVisible();
  await replay.getByRole('button', { name: 'Previous step' }).click();
  await expect(replay.getByText(/^Step 1 of /)).toBeVisible();
  await replay.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(replay.getByRole('heading', { name: 'Settlement' })).toBeVisible();
  const screenshot = await page.screenshot({ path: testInfo.outputPath('replay-mobile.png') });
  await testInfo.attach('Hand replay on mobile', { body: screenshot, contentType: 'image/png' });
  await replay.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'View statistics' }).click();
  const stats = page.getByRole('dialog', { name: 'Player statistics' });
  await expect(stats.getByText('Hands played')).toBeVisible();
  await expect(stats.locator('dl > div').filter({ hasText: 'Hands played' }).locator('dd')).toHaveText('1');
  await expect(stats.getByText('Under 1 min')).toBeVisible();
  await expect(stats.getByText(/Practice · 1 hand/)).toBeVisible();
  const statsScreenshot = await page.screenshot({ path: testInfo.outputPath('statistics-mobile.png') });
  await testInfo.attach('Guest statistics on mobile', { body: statsScreenshot, contentType: 'image/png' });

});
