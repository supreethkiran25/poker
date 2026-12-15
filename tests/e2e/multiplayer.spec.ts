import { expect, test } from '@playwright/test';
import { createTable, onboard } from './helpers.js';

test('private invite keeps seats, chat and authoritative settlement in sync', async ({ browser, browserName }) => {
  const hostContext = await browser.newContext({viewport:{width:1440,height:900}});
  const guestContext = await browser.newContext({viewport:{width:390,height:844}});
  try {
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();
    await guest.addInitScript(() => {
      const sockets: WebSocket[] = [];
      const NativeSocket = window.WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          sockets.push(this);
        }
      };
      window.addEventListener('poker-test-drop', () => {
        for (const socket of sockets) if (socket.readyState === NativeSocket.OPEN) socket.close();
      });
    });
    await host.goto('http://127.0.0.1:4411');
    const invite = await createTable(host, 'Avery');
    await guest.goto(invite);
    await onboard(guest,'Blair','Open invite');
    await guest.getByRole('dialog').getByRole('button',{name:'Join table'}).click();
    await expect(guest.getByRole('heading',{name:'Friday Hold’em'})).toBeVisible();
    await guest.getByRole('button',{name:'I’m ready'}).click();
    await host.getByRole('button',{name:'Start game'}).click();
    for (const page of [host,guest]) {
      await expect(page.getByRole('main',{name:'Poker table'})).toBeVisible();
      await expect(page.locator('.felt-hand [role=img]')).toHaveCount(2);
    }
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
      await host.screenshot({path:`${process.env.POKER_SCREENSHOTS}/1440-table.png`,animations:'disabled'});
      await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-table.png`,animations:'disabled'});
    }
    const cards = await guest.locator('.felt-hand [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
    await guest.reload();
    await expect.poll(() => guest.locator('.felt-hand [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')))).toEqual(cards);
    await guestContext.setOffline(true);
    await guest.evaluate(() => window.dispatchEvent(new Event('poker-test-drop')));
    await expect(guest.getByRole('status').filter({hasText:'Reconnecting'})).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-reconnecting.png`});
    await guestContext.setOffline(false);
    await expect(guest.getByRole('status').filter({hasText:'Reconnecting'})).toHaveCount(0);
    await expect.poll(() => guest.locator('.felt-hand [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')))).toEqual(cards);
    await guest.getByRole('button',{name:'Table chat'}).click();
    await guest.getByRole('textbox',{name:'Message'}).fill('Good luck!');
    await guest.getByRole('button',{name:'Send message'}).click();
    await expect(guest.getByRole('log').getByText('Good luck!')).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-chat.png`});
    await host.getByRole('button',{name:'Table chat'}).click();
    await expect(host.getByRole('log').getByText('Good luck!')).toBeVisible();
    await host.getByRole('button',{name:'Close',exact:true}).click();
    await guest.getByRole('button',{name:'Close',exact:true}).click();
    await host.getByRole('button',{name:'Fold',exact:true}).click();
    await expect(host.getByText('Hand 1 complete',{exact:true})).toBeVisible();
    await expect(guest.getByText('Hand 1 complete',{exact:true})).toBeVisible();
    await expect(host.getByText(/Blair won/)).toBeVisible();
    await expect(guest.getByText(/Blair won/)).toBeVisible();
    await host.getByRole('button',{name:'Deal next hand'}).click();
    await expect(guest.getByText(/Hand 2 ·/)).toBeVisible();
    await host.goBack();
    await expect(host.getByRole('main',{name:'Poker table'})).toBeVisible();
    await host.getByRole('button',{name:'Table menu'}).click();
    await host.getByRole('button',{name:'Leave table',exact:true}).click();
    await host.getByRole('button',{name:/confirm.*leave|leave table|leave.*cash/i}).last().click();
    await expect(host.getByRole('heading',{name:'Home',exact:true})).toBeVisible();
  } finally {
    await guestContext.close();
    await hostContext.close();
  }
});

test('invalid invite stays visible for correction', async ({page}) => {
  await page.goto('/room/00000');
  await onboard(page,'Casey','Open invite');
  await page.getByRole('dialog').getByRole('button',{name:'Join table'}).click();
  await expect(page.getByRole('alert')).toContainText('Room not found');
  await expect(page.getByLabel('Room code or invite link')).toHaveValue('00000');
});

test('practice runs repeated hands after microphone denial', async ({page, browserName}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => Promise.reject(new DOMException('Denied by test', 'NotAllowedError')),
    });
  });
  await page.goto('/');
  await onboard(page,'Drew','Practice with bots');
  const practice = page.getByRole('dialog',{name:'Practice with bots'});
  await practice.getByLabel('Opponents').selectOption('1');
  await practice.getByRole('button',{name:'Start practice'}).click();
  await expect(page.getByRole('heading',{name:'Practice table'})).toBeVisible();
  await page.getByRole('button',{name:'Enable microphone'}).click();
  await expect(page.getByRole('alert')).toContainText('Mic permission denied');
  for (let hand = 1; hand <= 5; hand++) {
    await expect(page.getByText(new RegExp(`Hand ${hand} ·`))).toBeVisible();
    if (hand === 3) {
      await page.reload();
      await expect(page.getByRole('heading',{name:'Practice table'})).toBeVisible();
    }
    const complete = page.getByText(`Hand ${hand} complete`,{exact:true});
    const fold = page.getByRole('button',{name:'Fold',exact:true});
    await expect(fold.or(complete).first()).toBeVisible({timeout:12000});
    if (await fold.isVisible()) await fold.click();
    await expect(complete).toBeVisible();
    if (hand < 5) await page.getByRole('button',{name:'Deal next hand'}).click();
  }
  if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
    await page.getByRole('button',{name:'Recap',exact:true}).click();
    const target = `${process.env.POKER_SCREENSHOTS}/390-recap.png`;
    await page.screenshot({path:target,animations:'disabled'});
  }
});

test('installed shell displays a local offline screen', async ({page,context,browserName}) => {
  test.skip(browserName !== 'chromium','Offline emulation is covered in Chromium.');
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading',{name:'You’re offline'})).toBeVisible();
  if (process.env.POKER_SCREENSHOTS) await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-offline.png`});
  await context.setOffline(false);
  await page.getByRole('link',{name:'Try again'}).click();
  await expect(page.getByRole('heading',{name:'Home',exact:true})).toBeVisible();
});
