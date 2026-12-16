import { expect, test } from '@playwright/test';

test('guest friend link, acceptance and local blocking', async ({ browser, baseURL }, testInfo) => {
  const first = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const second = await browser.newContext();
  try {
    const alex = await first.newPage();
    const blair = await second.newPage();

    async function openFriends(page: typeof alex, url: string, name: string) {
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
