import { expect, test } from '@playwright/test';
import { createTable, onboard } from './helpers.js';

test('an invited guest watches settled public results with no seat or betting controls', async ({ browser, baseURL }, testInfo) => {
  const contexts = await Promise.all([
    browser.newContext(), browser.newContext(),
    browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }),
  ]);
  try {
    const [host, player, viewer] = await Promise.all(contexts.map(context => context.newPage()));
    await host.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        value: async (link: string) => sessionStorage.setItem('test-watch-link', link),
      });
    });
    await host.goto(baseURL!);
    const invite = await createTable(host, 'Cameron');
    await player.goto(invite);
    await onboard(player, 'Drew', 'Open invite');
    await player.getByRole('dialog').getByRole('button', { name: 'Join table' }).click();
    await player.getByRole('button', { name: 'I’m ready' }).click();
    await host.getByRole('button', { name: 'Invite friends' }).click();
    await host.getByRole('button', { name: 'Copy spectator link' }).click();
    await expect(host.getByText('Spectator link copied.')).toBeVisible();
    await viewer.goto(await host.evaluate(() => sessionStorage.getItem('test-watch-link')!));
    await viewer.getByRole('button', { name: 'Watch table', exact: true }).click();
    const profile = viewer.getByRole('dialog', { name: 'Set up your guest profile' });
    await profile.getByLabel('Display name').fill('Sky');
    await profile.getByRole('checkbox').check();
    await profile.getByRole('button', { name: 'Continue' }).click();
    await expect(viewer.getByText('Waiting for the hand to finish.')).toBeVisible();
    await host.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await expect(host.getByText('2 of 6 seats filled')).toBeVisible();
    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(viewer.getByRole('region', { name: 'Betting actions' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Fold', exact: true }).click();
    await expect(viewer.getByRole('region', { name: 'Hand 1 results' }).getByText(/Drew won/)).toBeVisible({ timeout: 10000 });
    await expect(viewer.getByRole('dialog').locator('.play-card')).toHaveCount(0);
    const screenshot = await viewer.screenshot({ path: testInfo.outputPath('spectator-mobile.png') });
    await testInfo.attach('Spectator view on mobile', { body: screenshot, contentType: 'image/png' });
    await host.getByRole('button', { name: 'Table menu' }).click();
    await host.getByRole('button', { name: 'Invite friends' }).click();
    await host.getByRole('button', { name: 'Revoke spectator access' }).click();
    await expect(viewer.getByText('This spectator link is unavailable.')).toBeVisible({ timeout: 10000 });
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});
