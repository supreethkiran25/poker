import { expect, test, type Browser, type Page } from '@playwright/test';
import { onboard } from './helpers.js';

const origin = `http://127.0.0.1:${process.env.POKER_E2E_PORT ?? 4411}`;
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

async function startRoom(browser: Browser, count: number, variant: 'holdem' | 'omaha', directory: string, record: 'desktop-mobile' | 'mobile') {
  const contexts = await Promise.all(Array.from({ length: count }, (_, index) => browser.newContext({
    viewport: index === 0 && record === 'desktop-mobile' ? desktop : mobile,
    recordVideo: index < (record === 'desktop-mobile' ? 2 : 1) ? { dir: directory, size: index === 0 && record === 'desktop-mobile' ? desktop : mobile } : undefined,
  })));
  try {
    const pages = await Promise.all(contexts.map(context => context.newPage()));
    const host = pages[0];
    await host.goto(origin);
    await onboard(host, 'Avery', 'Create table');
    const create = host.getByRole('dialog', { name: 'Create a private table' });
    await create.getByLabel('Table name').fill('Ceramic Room');
    await create.getByLabel('Seats').selectOption(String(count));
    await create.getByLabel('Game variant').selectOption(variant);
    await create.getByRole('button', { name: 'Create table' }).click();
    await expect(host.getByRole('heading', { name: 'Ceramic Room' })).toBeVisible();
    const names = ['Blair', 'Morgan', 'Robin', 'Sasha', 'Rowan', 'Samir', 'Alma', 'Luca', 'Daria'];
    for (const [index, guest] of pages.slice(1).entries()) {
      await guest.goto(host.url());
      await onboard(guest, names[index], 'Open invite');
      await guest.getByRole('dialog').getByRole('button', { name: 'Join table' }).click();
      await guest.getByRole('button', { name: 'I’m ready' }).click();
    }
    await host.getByRole('button', { name: 'Start game' }).click();
    return {
      pages,
      close: async () => {
        for (const [index, context] of contexts.entries()) {
          const video = pages[index].video();
          await context.close();
          if (video) await video.saveAs(`${directory}/${index === 0 && record === 'desktop-mobile' ? 'desktop' : 'mobile'}.webm`);
        }
      },
    };
  } catch (error) {
    await Promise.all(contexts.map(context => context.close()));
    throw error;
  }
}

function callOrCheck(page: Page) {
  return page.getByRole('button', { name: /^(Call ◈|Check$)/ });
}

async function advanceAction(pages: Page[]) {
  let acting = -1;
  await expect.poll(async () => {
    const available = await Promise.all(pages.map(async page => {
      const button = callOrCheck(page);
      return await button.isVisible() && await button.isEnabled();
    }));
    acting = available.indexOf(true);
    return acting;
  }).toBeGreaterThanOrEqual(0);
  await callOrCheck(pages[acting]).click();
}

async function checkGeometry(page: Page, count: number) {
  await expect(page.locator('.v2-seat')).toHaveCount(count);
  await expect(page.locator('.v2-owned-stack')).toHaveCount(count);
  const issues = await page.locator('.v2-stage').evaluate(stage => {
    const view = document.documentElement.getBoundingClientRect();
    const boxes = Array.from(stage.querySelectorAll('.v2-seat, .v2-local-cards, .v2-community, .v2-table-img'))
      .map(node => ({ label: node.className, rect: node.getBoundingClientRect() }));
    return boxes.filter(({ rect }) => rect.left < view.left - 1 || rect.right > view.right + 1 ||
      rect.top < 0 || rect.bottom > innerHeight + 1).map(({ label }) => label);
  });
  expect(issues).toEqual([]);
}

test('four independent players see the same showdown and keep table geometry while sizing', async ({ browser }, info) => {
  test.setTimeout(160_000);
  const room = await startRoom(browser, 4, 'holdem', info.outputDir, 'desktop-mobile');
  const [host, guest] = room.pages;
  const splitFixture = process.env.POKER_E2E_SPLIT === '1';
  try {
    await checkGeometry(host, 4);
    await checkGeometry(guest, 4);
    const start = Date.now();
    const firstAction = room.pages[3];
    const geometry = await firstAction.locator('.v2-stage').boundingBox();
    await firstAction.getByRole('button', { name: 'Raise', exact: true }).click();
    await expect(firstAction.getByRole('dialog', { name: 'Choose raise amount' })).toBeVisible();
    expect(await firstAction.locator('.v2-stage').boundingBox()).toEqual(geometry);
    await firstAction.getByRole('dialog', { name: 'Choose raise amount' }).getByRole('button', { name: 'Close' }).click();

    let hand = 1;
    while (Date.now() - start < 61_000 || hand === 1) {
      const mobileGeometry = await guest.locator('.v2-stage').boundingBox();
      for (let action = 0; action < 16; action++) {
        await advanceAction(room.pages);
        await host.waitForTimeout(1450);
        if (await host.getByText(`Hand ${hand} complete`, { exact: true }).isVisible()) break;
        expect(await guest.locator('.v2-stage').boundingBox()).toEqual(mobileGeometry);
      }
      await expect(host.getByText(`Hand ${hand} complete`, { exact: true })).toBeVisible();
      await expect(guest.getByText(`Hand ${hand} complete`, { exact: true })).toBeVisible();
      if (hand === 1) {
        await host.screenshot({ path: info.outputPath('four-desktop.png'), animations: 'disabled' });
        await guest.screenshot({ path: info.outputPath('four-mobile.png'), animations: 'disabled' });
        await expect(host.locator('.v2-opponent-cards [role="img"][aria-label*=" of "]')).toHaveCount(6);
        if (splitFixture) {
          await expect(host.getByText('Hand 1 · Split pot', { exact: true })).toBeVisible();
          await expect(host.locator('.v2-seat[data-winner="true"]')).toHaveCount(4);
          await host.screenshot({ path: info.outputPath('split-pot.png'), animations: 'disabled' });
          break;
        }
      }
      if (Date.now() - start >= 61_000) break;
      await host.getByRole('button', { name: 'Deal next hand' }).click();
      hand++;
    }
  } finally {
    await room.close();
  }
});

for (const configuration of [{ count: 8, variant: 'holdem' }, { count: 10, variant: 'omaha' }] as const) {
  test(`${configuration.count}-seat ${configuration.variant} portrait scene`, async ({ browser }, info) => {
    test.setTimeout(100_000);
    const room = await startRoom(browser, configuration.count, configuration.variant, info.outputDir, 'mobile');
    try {
      const host = room.pages[0];
      await checkGeometry(host, configuration.count);
      await expect(host.locator('.v2-local-cards [role="img"]')).toHaveCount(configuration.variant === 'omaha' ? 4 : 2);
      for (let action = 0; action < configuration.count; action++) {
        await advanceAction(room.pages);
        await host.waitForTimeout(600);
      }
      await expect(host.locator('.v2-community [role="img"]')).toHaveCount(3);
      await expect(host.locator('.v2-center-stack .v2-chips')).toBeVisible();
      await host.screenshot({ path: info.outputPath(`${configuration.count}-mobile.png`), animations: 'disabled' });
      await host.waitForTimeout(1400);
    } finally {
      await room.close();
    }
  });
}
