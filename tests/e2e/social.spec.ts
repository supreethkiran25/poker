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
