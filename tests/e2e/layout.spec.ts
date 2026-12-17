import { expect, test } from '@playwright/test';
import { onboard } from './helpers.js';

test('home, setup, lobby and profile fit the viewport', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Home',exact:true})).toBeVisible();
  await expect(page.getByRole('heading', {name:'Recent activity'})).toHaveCount(0);
  const width = page.viewportSize()!.width;
  const noOverflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await noOverflow();
  const capture = async (name: string) => {
    if (process.env.POKER_SCREENSHOTS && [390,1440].includes(width)) {
      await page.screenshot({path: `${process.env.POKER_SCREENSHOTS}/${width}-${name}.png`,fullPage:true,animations:'disabled'});
    }
  };
  await capture('home');
  await onboard(page,'Avery','Create table');
  const create = page.getByRole('dialog',{name:'Create a private table'});
  await noOverflow();
  await capture('create');
  await create.getByText('Advanced settings', { exact: true }).click();
  for (const [label, value] of [['Small blind', '5'], ['Big blind', '10']]) {
    const blind = create.getByLabel(label, { exact: true });
    await blind.clear();
    await expect(blind).toHaveValue('');
    await blind.pressSequentially(value);
    await expect(blind).toHaveValue(value);
  }
  await create.getByRole('button',{name:'Create table'}).click();
  await expect(page.getByRole('heading',{name:'Waiting room'})).toBeVisible();
  await noOverflow();
  await capture('lobby');
  await page.getByRole('button', {name:'Leave table',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Leave table',exact:true}).click();
  await page.getByRole('navigation').getByRole('button',{name:'Activity'}).click();
  await expect(page.getByText('Table return')).toBeVisible();
  await capture('activity');
  await page.getByRole('navigation').getByRole('button',{name:'Profile'}).click();
  await expect(page.getByRole('heading',{name:'Guest profile'})).toBeVisible();
  await capture('profile');
  await page.getByRole('navigation').getByRole('button',{name:'Tables'}).click();
  await page.getByRole('button',{name:/Join a table/i}).click();
  await expect(page.getByRole('dialog',{name:'Join a private table'})).toBeVisible();
  await capture('join');
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:/Practice with bots/i}).click();
  await expect(page.getByRole('dialog',{name:'Practice with bots'})).toBeVisible();
  await capture('practice');
  await noOverflow();
});

test('ten occupied seats fit on the smallest phone', async ({page}) => {
  test.skip(page.viewportSize()?.width !== 320);
  await page.goto('/');
  await onboard(page, 'Avery', 'Create table');
  const create = page.getByRole('dialog', {name:'Create a private table'});
  await create.getByLabel('Seats', {exact:true}).selectOption('10');
  await create.getByRole('button',{name:'Create table'}).click();
  await page.getByRole('button',{name:'Manage bots'}).click();
  await expect(page.getByRole('dialog',{name:'Manage bots'})).toBeVisible();
  if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/320-bots.png`});
  await page.getByTitle('Fill all empty seats with a realistic mix of players').click();
  await expect(page.getByText(/(?:9|10) of 10 seats filled/)).toBeVisible();
  const add = page.getByRole('button', {name:'+ Seat This Bot', exact:true}).first();
  if (await page.getByText('9 of 10 seats filled').isVisible() && await add.isEnabled()) await add.click();
  await page.getByRole('button', {name:'Done', exact:true}).click();
  await expect(page.getByText('10 of 10 seats filled')).toBeVisible();
  await page.getByRole('button',{name:'Start game'}).click();
  await expect(page.locator('.v2-seat')).toHaveCount(10);
  await page.getByRole('banner').getByRole('button', {name:'Table menu'}).click();
  await expect(page.getByRole('banner').getByRole('button', {name:'Leave table'})).toBeVisible();
  await page.getByRole('dialog', {name:'Table menu'}).getByRole('button', {name:'Close'}).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const boxes = await page.locator('.v2-seat, .v2-community, .v2-local-cards').evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect();
    return { seat: node.classList.contains('v2-seat'), left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom };
  }));
  for (const [i, box] of boxes.entries()) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(320);
    if (box.seat) {
      expect(box.right - box.left).toBeGreaterThanOrEqual(44);
      expect(box.bottom - box.top).toBeGreaterThanOrEqual(44);
    }

    for (const other of boxes.slice(i + 1)) {
      expect(box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top).toBe(true);
    }
  }
  if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/320-ten-seats.png`,fullPage:true});
});
