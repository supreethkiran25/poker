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
      await expect(page.locator('.v2-local-cards [role=img]')).toHaveCount(2);
    }
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
      await host.screenshot({path:`${process.env.POKER_SCREENSHOTS}/1440-table.png`,animations:'disabled'});
      await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-table.png`,animations:'disabled'});
    }
    const cards = await guest.locator('.v2-local-cards [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
    await guest.reload();
    await expect.poll(() => guest.locator('.v2-local-cards [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')))).toEqual(cards);
    await guestContext.setOffline(true);
    await guest.evaluate(() => window.dispatchEvent(new Event('poker-test-drop')));
    await expect(guest.getByRole('status').filter({hasText:'Reconnecting'})).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-reconnecting.png`});
    await guestContext.setOffline(false);
    await expect(guest.getByRole('status').filter({hasText:'Reconnecting'})).toHaveCount(0);
    await expect.poll(() => guest.locator('.v2-local-cards [role=img]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')))).toEqual(cards);
    await guest.getByRole('button',{name:'Table chat'}).click();
    await guest.getByRole('textbox',{name:'Message'}).fill('Good luck!');
    await guest.getByRole('button',{name:'Send message'}).click();
    await expect(guest.getByRole('log').getByText('Good luck!')).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-chat.png`});
    await host.getByRole('button',{name:'Table chat'}).click();
    await expect(host.getByRole('log').getByText('Good luck!')).toBeVisible();
    await host.getByRole('button',{name:'Close',exact:true}).click();
    await guest.getByRole('button',{name:'Close',exact:true}).click();
    const turnStart = performance.now();
    await host.getByRole('button',{name:'Fold',exact:true}).click();
    await expect(host.getByText('Hand 1 complete',{exact:true})).toBeVisible();
    await expect(guest.getByText('Hand 1 complete',{exact:true})).toBeVisible();
    if (process.env.POKER_MEASURE) console.log(`Browser click to both rendered settlements (${browserName}, loopback): ${Math.round(performance.now() - turnStart)} ms`);
    await expect(host.getByText(/Blair won/)).toBeVisible();
    await expect(guest.getByText(/You won/)).toBeVisible();
    await expect(host.locator('.v2-seat[data-winner="true"]').filter({hasText:'Blair'}).locator('.v2-seat-status strong')).toBeVisible();
    await expect(guest.locator('.v2-local .v2-seat').locator('.v2-seat-status strong')).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await guest.screenshot({path:`${process.env.POKER_SCREENSHOTS}/390-result.png`});
    await host.getByRole('button',{name:'Deal next hand'}).click();
    await expect(guest.getByText(/Hand 2 ·/)).toBeVisible();
    await guest.getByRole('button', {name:'Table menu'}).click();
    await guest.getByRole('button', {name:'Previous hand'}).click();
    await expect(guest.getByRole('dialog', {name:'Hand recap'}).getByText(/You won/)).toBeVisible();
    await guest.getByRole('dialog', {name:'Hand recap'}).getByRole('button', {name:'Close'}).click();
    await host.goBack();
    await expect(host.getByRole('main',{name:'Poker table'})).toBeVisible();
    await expect(host.getByText('Winner',{exact:true})).toHaveCount(0);
    const leave = host.getByRole('banner').getByRole('button',{name:'Leave table',exact:true});
    await leave.click();
    await host.getByRole('button',{name:'Stay at table'}).click();
    await expect(host.getByRole('main',{name:'Poker table'})).toBeVisible();
    await leave.click();
    await expect(host.getByRole('dialog',{name:'Leave table?'})).toBeVisible();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') await host.screenshot({path:`${process.env.POKER_SCREENSHOTS}/1440-leave.png`});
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
  const microphone = page.getByRole('banner').getByRole('button', { name: 'Enable microphone' });
  if (process.env.VOICE_ENABLED === 'false') {
    await expect(microphone).toHaveCount(0);
  } else {
    await microphone.click();
    await expect(page.getByRole('alert')).toContainText('Mic permission denied');
  }
  for (let hand = 1; hand <= 5; hand++) {
    await expect(page.getByText(new RegExp(`Hand ${hand} ·`))).toBeVisible();
    if (hand === 3) {
      await page.reload();
      await expect(page.getByRole('heading',{name:'Practice table'})).toBeVisible();
    }
    const complete = page.getByText(`Hand ${hand} complete`,{exact:true});
    const betting = page.getByRole('region',{name:'Betting actions'});
    await expect(betting.or(complete).first()).toBeVisible({timeout:12000});
    if (await betting.isVisible()) {
      await page.getByRole('button',{name:'Fold',exact:true}).click();
    }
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

test('beta feedback is acknowledged and version is visible', async ({page}) => {
  await page.goto('/profile');
  await page.getByRole('button', {name:'Help', exact:true}).click();
  await expect(page.getByRole('dialog', {name:'Help'}).getByText(/^Build /)).toBeVisible();
  await page.getByRole('button', {name:'Close',exact:true}).click();
  await page.getByRole('button', {name:'Send feedback',exact:true}).click();
  const form = page.getByRole('dialog', {name:'Send feedback'});
  await form.getByLabel('What happened?').fill('Beta verification message from the browser suite.');
  await form.getByRole('button', {name:'Send feedback'}).click();
  await expect(form.getByRole('status')).toHaveText('Feedback sent.');
});

test('beta voice gate hides microphone controls while the lobby still works', async ({page}) => {
  test.skip(process.env.VOICE_ENABLED !== 'false', 'Run with the staging voice flag disabled.');
  await page.goto('/');
  await createTable(page, 'Avery');
  await expect(page.getByText('Voice chat is unavailable in this beta.')).toBeVisible();
  await expect(page.getByRole('button', {name:'Enable microphone'})).toHaveCount(0);
  await expect(page.getByRole('button', {name:'Manage bots'})).toBeVisible();
});

test('room-code join plays all four streets and renders the same showdown', async ({browser, baseURL}) => {
  const desktop = await browser.newContext({viewport:{width:1440,height:900}});
  const mobile = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    const host = await desktop.newPage();
    const guest = await mobile.newPage();
    await host.goto(baseURL!);
    const invite = await createTable(host, 'Avery');
    await guest.goto(baseURL!);
    await guest.getByRole('button',{name:/Join a table/i}).click();
    const onboarding = guest.getByRole('dialog',{name:'Set up your guest profile'});
    await onboarding.getByLabel('Display name').fill('Blair');
    await onboarding.getByRole('checkbox').check();
    await onboarding.getByRole('button',{name:'Continue'}).click();
    const join = guest.getByRole('dialog',{name:'Join a private table'});
    await join.getByLabel('Room code or invite link').fill(new URL(invite).pathname.split('/').at(-1)!);
    await join.getByRole('button',{name:'Join table'}).click();
    await guest.getByRole('button',{name:'I’m ready'}).click();
    await host.getByRole('button',{name:'Start game'}).click();
    const stage = host.locator('.v2-stage');
    const tableBounds = await stage.boundingBox();
    const raise = host.getByRole('button', {name: 'Raise', exact: true});
    expect((await raise.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    await raise.click();
    expect(await stage.boundingBox()).toEqual(tableBounds);
    const slider = host.getByRole('slider',{name:'Raise amount slider'});
    const minimum = Number(await host.getByLabel('Raise to',{exact:true}).getAttribute('min'));
    await slider.press('ArrowRight');
    await expect(host.getByLabel('Raise to',{exact:true})).toHaveValue(String(minimum + 50));
    await host.getByRole('dialog', {name: 'Choose raise amount'}).getByRole('button', {name: 'Close'}).click();
    await expect(host.getByRole('button',{name:'Fold',exact:true})).toBeVisible();
    for (const page of [host,guest]) {
      await expect(page.locator('.v2-opponents').getByRole('img',{name:'Face-down card'})).toHaveCount(2);
      const timer = page.locator('.v2-turn-banner').getByRole('timer');
      await expect(timer).toHaveText(/^\d+s left$/);
    }
    const timer = host.getByRole('timer', {name:'Turn time remaining for You'});
    const initialTime = await timer.textContent();
    await expect(timer).not.toHaveText(initialTime!);
    await host.getByRole('button',{name:/^Call /}).click();
    await guest.getByRole('button',{name:'Check',exact:true}).click();
    for (const [street,count] of [['Flop',3],['Turn',4],['River',5]] as const) {
      for (const page of [host,guest]) await expect(page.locator('.v2-community [role=img]')).toHaveCount(count);
      if (street === 'River' && process.env.POKER_SCREENSHOTS) {
        for (const [page,width] of [[host,1440],[guest,390]] as const) {
          await page.screenshot({path:`${process.env.POKER_SCREENSHOTS}/${width}-river.png`,animations:'disabled'});
        }
      }
      await guest.getByRole('button',{name:'Check',exact:true}).click();
      await host.getByRole('button',{name:'Check',exact:true}).click();
    }
    for (const page of [host,guest]) {
      await expect(page.getByText('Hand 1 complete',{exact:true})).toBeVisible();
      await expect(page.locator('.v2-pot-badge strong')).toContainText('200 awarded');
      await expect(page.locator('.table-result li').first()).toContainText('won');
      const revealed = page.locator('.v2-opponent-cards').getByRole('img', {name: / of /});
      await expect(revealed).toHaveCount(2);
      await expect.poll(async () => (await revealed.first().boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(34);
    }
  } finally {
    await mobile.close();
    await desktop.close();
  }
});

test('touch invite continues after onboarding and Back closes chat without leaving the hand', async ({ browser, browserName }) => {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const mobile = await browser.newContext({
    viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: browserName !== 'firefox',
  });
  try {
    const host = await desktop.newPage();
    const guest = await mobile.newPage();
    await host.goto('http://127.0.0.1:4411/');
    const invite = await createTable(host, 'Avery');
    await guest.goto(invite);
    const profile = guest.getByRole('dialog', { name: 'Set up your guest profile' });
    await profile.getByLabel('Display name').fill('Blair');
    await profile.getByRole('checkbox').check();
    await profile.getByRole('button', { name: 'Continue' }).click();
    await expect(guest.getByRole('heading', { name: 'Friday Hold’em' })).toBeVisible();
    await guest.getByRole('button', { name: 'I’m ready' }).click();
    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(guest.getByRole('main', { name: 'Poker table' })).toBeVisible();
    await guest.getByRole('button', { name: 'Table chat' }).click();
    const chat = guest.getByRole('dialog', { name: 'Table chat' });
    await expect(chat).toBeVisible();
    await guest.goBack();
    await expect(chat).toHaveCount(0);
    await expect(guest.getByRole('main', { name: 'Poker table' })).toBeVisible();
    await expect(guest).toHaveURL(invite);
    const cards = await guest.locator('.v2-local-cards [role=img]').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
    await guest.goBack();
    await expect(guest.getByRole('button', { name: 'Resume table' })).toBeVisible();
    await guest.getByRole('button', { name: 'Resume table' }).click();
    await expect(guest).toHaveURL(invite);
    await expect.poll(() => guest.locator('.v2-local-cards [role=img]').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).toEqual(cards);
    await host.getByRole('button', { name: /^Call / }).click();
    await expect(guest.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
    const quickActions = guest.getByRole('region', {name:'Betting actions'});
    const [fold, check, allIn] = await Promise.all(['Fold','Check','All-in'].map(name =>
      quickActions.getByRole('button', {name, exact:true}).boundingBox()));
    expect(fold!.x).toBeLessThan(check!.x);
    expect(check!.x).toBeLessThan(allIn!.x);
    expect(fold!.y).toBe(check!.y);
    expect(check!.y).toBe(allIn!.y);
    const footer = guest.locator('.table-actions');
    const bottomClearance = await footer.evaluate(node => node.getBoundingClientRect().bottom -
      node.querySelector('.bet-quick-actions')!.getBoundingClientRect().bottom);
    expect(bottomClearance).toBeGreaterThanOrEqual(12);
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
      await guest.screenshot({ path: `${process.env.POKER_SCREENSHOTS}/393-touch-table.png`, animations: 'disabled' });
    }
    await guest.setViewportSize({ width: 852, height: 393 });
    await guest.getByRole('button', { name: 'Raise', exact:true }).click();
    const sizing = guest.getByRole('dialog', {name:'Choose raise amount'});
    await expect(sizing.getByRole('timer')).toBeVisible();
    await expect(sizing.getByRole('slider')).toBeVisible();
    await sizing.getByRole('button', {name:'Close'}).click();
    await expect(guest.getByRole('button', {name:'Check', exact:true})).toBeVisible();
    await expect(guest.getByRole('main', { name: 'Poker table' })).toBeVisible();
  } finally {
    await mobile.close();
    await desktop.close();
  }
});

test('a returning guest keeps their profile and seat after browser storage is reopened', async ({ browser, browserName }) => {
  const first = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: [] });
  let reopened: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  try {
    const page = await first.newPage();
    await page.goto('http://127.0.0.1:4411/');
    await createTable(page, 'Avery');
    const room = page.url();
    const identity = await page.evaluate(() => localStorage.getItem('poker_player_id'));
    expect(identity).toBeTruthy();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Friday Hold’em' })).toBeVisible();
    const storageState = await first.storageState();
    await first.close();
    reopened = await browser.newContext({ storageState, viewport: { width: 390, height: 844 } });
    const restored = await reopened.newPage();
    await restored.goto('http://127.0.0.1:4411/');
    await expect(restored).toHaveURL(room);
    await expect(restored.getByRole('heading', { name: 'Friday Hold’em' })).toBeVisible();
    expect(await restored.evaluate(() => localStorage.getItem('poker_player_id'))).toBe(identity);
    await expect(restored.getByRole('dialog', { name: 'Set up your guest profile' })).toHaveCount(0);
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
      await restored.screenshot({ path: `${process.env.POKER_SCREENSHOTS}/390-restored-lobby.png` });
    }
  } finally {
    await reopened?.close();
    await first.close();
  }
});

test('table utilities use predictable dialogs and retain hand and wallet information', async ({ browser, browserName }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4411/');
    await onboard(page, 'Blair', 'Practice with bots');
    await page.getByLabel('Opponents').selectOption('1');
    await page.getByRole('button', { name: 'Start practice' }).click();
    await expect(page.getByRole('main', { name: 'Poker table' })).toBeVisible();
    await page.getByRole('button', { name: 'Table menu' }).click();
    await page.getByRole('button', { name: 'Table settings' }).click();
    const settings = page.getByRole('dialog', { name: 'Table settings' });
    await settings.getByLabel('Mute game sounds').check();
    if (process.env.POKER_SCREENSHOTS && browserName === 'chromium') {
      await page.screenshot({ path: `${process.env.POKER_SCREENSHOTS}/390-settings.png`, animations: 'disabled' });
    }
    await settings.getByRole('button', { name: 'Save settings' }).click();
    await expect(settings).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('poker_muted'))).toBe('true');
    await page.getByRole('button', { name: 'Fold', exact: true }).click();
    await page.getByRole('button', { name: 'Recap' }).click();
    const recap = page.getByRole('dialog', { name: 'Hand recap' });
    await expect(recap.getByRole('heading', { name: /won/ })).toBeVisible();
    await recap.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Table menu' }).click();
    await page.getByText('History and table information', { exact: true }).click();
    await page.getByRole('button', { name: 'Hand history' }).click();
    const history = page.getByRole('dialog', { name: 'Hand history' });
    await expect(history.getByText('Hand 1', { exact: true })).toBeVisible();
    await history.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Table menu' }).click();
    await page.getByRole('button', { name: 'Add chips' }).click();
    const rebuy = page.getByRole('dialog', { name: 'Add chips' });
    await expect(rebuy.getByText('Practice uses a separate stack.')).toBeVisible();
    const amount = rebuy.getByLabel('Chip amount', { exact: true });
    const slider = rebuy.getByRole('slider', { name: 'Chip amount slider' });
    await expect(amount).toHaveValue('1000');
    await slider.press('ArrowRight');
    await expect(amount).toHaveValue('2000');
    await slider.press('End');
    await expect(amount).toHaveValue('50000000');
  } finally {
    await context.close();
  }
});
