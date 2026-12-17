import { expect, test } from '@playwright/test';
import { onboard } from './helpers.js';

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test.describe(`${viewport.width}px chip presentation`, () => {
    test.use({ viewport });
    test('renders wager and payout frames from live gameplay', async ({ page }, testInfo) => {
      await page.addInitScript(() => {
        const strokes: number[] = [];
        Object.defineProperty(window, 'chipFlightStrokes', { value: strokes });
        const original = CanvasRenderingContext2D.prototype.ellipse;
        CanvasRenderingContext2D.prototype.ellipse = function (...args) {
          if (this.canvas.classList.contains('v2-chip-flights')) strokes.push(args[0]);
          return original.apply(this, args);
        };
      });
      await page.goto('/');
      await onboard(page, 'Avery', 'Practice with bots');
      const practice = page.getByRole('dialog', { name: 'Practice with bots' });
      await practice.getByLabel('Opponents').selectOption('1');
      await practice.getByRole('button', { name: 'Start practice' }).click();
      const arena = page.getByRole('main', { name: 'Poker table' });
      await expect(arena.locator('canvas.v2-chip-flights')).toBeVisible();
      const allIn = page.getByRole('button', { name: 'All-in', exact: true });
      const observedFrames = () => page.evaluate(() =>
        (window as Window & { chipFlightStrokes?: number[] }).chipFlightStrokes?.length ?? 0);
      await allIn.click();
      await page.getByRole("button", { name: /Confirm all-in/ }).click();
      await expect.poll(observedFrames).toBeGreaterThan(10);
      await expect(page.getByText('Hand 1 complete', { exact: true })).toBeVisible();
      await expect(arena.locator('[data-winner="true"]').first()).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('showdown.png') });
    });
  });
}
