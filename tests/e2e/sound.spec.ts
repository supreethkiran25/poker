import { expect, test } from '@playwright/test';

test('sound volume and individual cues persist across reloads', async ({ page }, info) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sound and haptics' }).click();
  const settings = page.getByRole('dialog', { name: 'Sound and haptics' });
  await settings.getByRole('slider').press('Home');
  await settings.getByRole('slider').press('ArrowRight');
  await settings.getByLabel('Incoming invitations').uncheck();
  await page.reload();
  await page.getByRole('button', { name: 'Sound and haptics' }).click();
  await expect(settings.getByRole('slider')).toHaveValue('1');
  await expect(settings.getByLabel('Incoming invitations')).not.toBeChecked();
  await page.screenshot({ path: info.outputPath('sound-desktop.png'), animations: 'disabled' });
});
