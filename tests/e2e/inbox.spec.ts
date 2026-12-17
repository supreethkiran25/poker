import { expect, test, type Page } from '@playwright/test';

async function friends(page: Page, url: string, name: string) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Open friends' }).click();
  const profile = page.getByRole('dialog', { name: 'Set up your guest profile' });
  await profile.getByLabel('Display name').fill(name);
  await profile.getByRole('checkbox').check();
  await profile.getByRole('button', { name: 'Continue' }).click();
  const sheet = page.getByRole('dialog', { name: 'Friends' });
  await expect(sheet.getByText('Your friend code')).toBeVisible();
  return sheet;
}

test('a friend request stays read and dismissed across inbox reloads', async ({ browser, baseURL }, info) => {
  const contexts = await Promise.all([browser.newContext(), browser.newContext({ viewport: { width: 390, height: 844 } })]);
  try {
    const [sender, receiver] = await Promise.all(contexts.map(context => context.newPage()));
    const inboxOwner = await friends(receiver, `${baseURL}/profile`, 'Blair');
    const code = await inboxOwner.getByText(/^[A-F0-9]{12}$/).textContent();
    const request = await friends(sender, `${baseURL}/profile?friend=${code}`, 'Avery');
    await request.getByRole('button', { name: 'Send friend request' }).click();
    await expect(request.getByText('Request sent')).toBeVisible();
    await inboxOwner.getByRole('button', { name: 'Close' }).click();
    await receiver.goto('/');
    await receiver.getByRole('button', { name: 'Notifications (1 unread)', exact: true }).click();
    const inbox = receiver.getByRole('dialog', { name: 'Notifications' });
    await expect(inbox.getByText('Friend request · Unread')).toBeVisible();
    await receiver.screenshot({ path: info.outputPath('inbox-mobile.png'), animations: 'disabled' });
    await inbox.getByRole('button', { name: 'Mark as read' }).click();
    await expect(inbox.getByText('Friend request', { exact: true })).toBeVisible();
    await receiver.reload();
    await receiver.getByRole('button', { name: 'Notifications', exact: true }).click();
    await expect(inbox.getByText('Friend request', { exact: true })).toBeVisible();
    await inbox.getByRole('button', { name: 'Dismiss' }).click();
    await expect(inbox.getByText('No notifications.')).toBeVisible();
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});
