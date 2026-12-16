import { expect, test, type Page } from '@playwright/test';

async function openFriends(page: Page, url: string, name: string) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Open friends' }).click();
  const onboard = page.getByRole('dialog', { name: 'Set up your guest profile' });
  await onboard.getByLabel('Display name').fill(name);
  await onboard.getByRole('checkbox').check();
  await onboard.getByRole('button', { name: 'Continue' }).click();
  const friends = page.getByRole('dialog', { name: 'Friends' });
  await expect(friends.getByText('Your friend code')).toBeVisible();
  return friends;
}


test('guest friend link, acceptance and local blocking', async ({ browser, baseURL }, testInfo) => {
  const first = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const second = await browser.newContext();
  try {
    const alex = await first.newPage();
    const blair = await second.newPage();

    const alexFriends = await openFriends(alex, `${baseURL}/profile`, 'Alex');
    const alexCode = await alexFriends.getByText(/^[A-F0-9]{12}$/).textContent();
    const blairFriends = await openFriends(blair, `${baseURL}/profile?friend=${alexCode}`, 'Blair');
    await expect(blairFriends.getByLabel('Friend code', { exact: true })).toHaveValue(alexCode!);
    await blairFriends.getByRole('button', { name: 'Send friend request' }).click();
    await expect(blairFriends.getByText('Request sent')).toBeVisible();
    await alexFriends.getByRole('button', { name: 'Close' }).click();
    await alex.getByRole('button', { name: 'Open friends' }).click();
    await alexFriends.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(alexFriends.getByRole('button', { name: 'Remove friend' })).toBeVisible();
    const screenshot = await alex.screenshot({ path: testInfo.outputPath('friends-mobile.png') });
    await testInfo.attach('Friends on mobile', { body: screenshot, contentType: 'image/png' });
    await alexFriends.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(alexFriends.getByText('Blocked', { exact: true })).toBeVisible();
    await alex.reload();
    await alex.getByRole('button', { name: 'Open friends' }).click();
    await expect(alexFriends.getByText(alexCode!)).toBeVisible();
    await expect(alexFriends.getByRole('button', { name: 'Unblock' })).toBeVisible();
  } finally {
    await first.close();
    await second.close();
  }
});

test('an accepted friend can send a live private-table invitation', async ({ browser, baseURL }, testInfo) => {
  const first = await browser.newContext();
  const second = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const host = await first.newPage();
    const guest = await second.newPage();
    const hostFriends = await openFriends(host, `${baseURL}/profile`, 'Morgan');
    const hostCode = await hostFriends.getByText(/^[A-F0-9]{12}$/).textContent();
    const guestFriends = await openFriends(guest, `${baseURL}/profile?friend=${hostCode}`, 'Taylor');
    await guestFriends.getByRole('button', { name: 'Send friend request' }).click();
    await expect(guestFriends.getByText('Request sent')).toBeVisible();
    await guestFriends.getByRole('button', { name: 'Close' }).click();
    await hostFriends.getByRole('button', { name: 'Close' }).click();
    await host.getByRole('button', { name: 'Open friends' }).click();
    await hostFriends.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(hostFriends.getByRole('button', { name: 'Remove friend' })).toBeVisible();
    await hostFriends.getByRole('button', { name: 'Close' }).click();
    await host.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Home' }).click();
    await host.getByRole('button', { name: 'Create table', exact: true }).click();
    await host.getByRole('dialog').getByRole('button', { name: 'Create table', exact: true }).click();
    await host.getByRole('button', { name: 'Invite friends' }).click();
    await host.getByRole('button', { name: 'Invite a friend' }).click();
    await hostFriends.getByRole('button', { name: 'Invite to table' }).click();
    await expect(hostFriends.getByRole('status')).toHaveText('Invitation sent.');
    await guest.getByRole('button', { name: 'View invitation' }).click();
    await expect(guestFriends.getByText('Morgan invited you to a table')).toBeVisible();
    const screenshot = await guest.screenshot({ path: testInfo.outputPath('invitation-mobile.png') });
    await testInfo.attach('Table invitation on mobile', { body: screenshot, contentType: 'image/png' });
    await guestFriends.getByRole('button', { name: 'Join invited table' }).click();
    await expect(guest.getByRole('heading', { name: 'Waiting room' })).toBeVisible();
    await expect(guest).toHaveURL(host.url());
  } finally {
    await first.close();
    await second.close();
  }
});

test('club members can RSVP and join a scheduled table after the host opens it', async ({ browser, baseURL }, testInfo) => {
  const desktop = await browser.newContext();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const owner = await desktop.newPage();
    const member = await mobile.newPage();
    await owner.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        value: async (link: string) => sessionStorage.setItem('test-club-link', link),
      });
    });
    async function openClubs(page: Page, url: string, name: string) {
      await page.goto(url);
      await page.getByRole('button', { name: 'Open clubs' }).click();
      const onboard = page.getByRole('dialog', { name: 'Set up your guest profile' });
      await onboard.getByLabel('Display name').fill(name);
      await onboard.getByRole('checkbox').check();
      await onboard.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByRole('dialog', { name: 'Private clubs' })).toBeVisible();
    }
    await openClubs(owner, `${baseURL}/tables`, 'Cameron');
    await owner.getByLabel('Club name').fill('Wednesday Hold’em');
    await owner.getByRole('button', { name: 'Create club', exact: true }).click();
    const ownerClub = owner.getByRole('dialog', { name: 'Wednesday Hold’em' });
    await ownerClub.getByRole('button', { name: 'Copy club link' }).click();
    const clubLink = await owner.evaluate(() => sessionStorage.getItem('test-club-link')!);
    await openClubs(member, clubLink, 'Robin');
    await member.getByRole('button', { name: 'Join club', exact: true }).click();
    const memberClub = member.getByRole('dialog', { name: 'Wednesday Hold’em' });
    await expect(memberClub.getByText('Cameron · Owner')).toBeVisible();
    await ownerClub.getByRole('button', { name: 'All clubs' }).click();
    await owner.getByRole('button', { name: 'Wednesday Hold’em', exact: true }).click();
    await ownerClub.getByRole('button', { name: 'Schedule game', exact: true }).click();
    await ownerClub.getByLabel('Game name').fill('Wednesday Game Night');
    const startsAt = Date.now() + 12000;
    const localTime = new Date(startsAt - new Date(startsAt).getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    await ownerClub.getByLabel('Starts at').fill(localTime);
    await ownerClub.getByRole('button', { name: 'Save game night' }).click();
    await expect(ownerClub.getByText('Wednesday Game Night', { exact: true })).toBeVisible();
    await expect(ownerClub.getByRole('button', { name: 'Open scheduled table' })).toHaveCount(0);
    await memberClub.getByRole('button', { name: 'All clubs' }).click();
    await member.getByRole('button', { name: 'Wednesday Hold’em', exact: true }).click();
    await memberClub.getByRole('button', { name: 'Going', exact: true }).click();
    await expect(memberClub.getByRole('button', { name: 'Going', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const screenshot = await member.screenshot({ path: testInfo.outputPath('game-night-mobile.png') });
    await testInfo.attach('Game night and RSVP on mobile', { body: screenshot, contentType: 'image/png' });
    await expect.poll(() => Date.now(), { timeout: 15000 }).toBeGreaterThanOrEqual(startsAt);
    await ownerClub.getByRole('button', { name: 'All clubs' }).click();
    await owner.getByRole('button', { name: 'Wednesday Hold’em', exact: true }).click();
    await ownerClub.getByRole('button', { name: 'Open scheduled table' }).click();
    await expect(owner.getByRole('heading', { name: 'Wednesday Game Night' })).toBeVisible();
    const tableCode = new URL(owner.url()).pathname.split('/').at(-1)!;
    expect((await member.request.get(`${baseURL}/api/rooms/${tableCode}`)).status()).toBe(404);
    await memberClub.getByRole('button', { name: 'All clubs' }).click();
    await member.getByRole('button', { name: 'Wednesday Hold’em', exact: true }).click();
    await memberClub.getByRole('button', { name: 'Join scheduled table' }).click();
    await expect(member.getByRole('heading', { name: 'Wednesday Game Night' })).toBeVisible();
    await expect(member).toHaveURL(owner.url());
  } finally {
    await desktop.close();
    await mobile.close();
  }
});
