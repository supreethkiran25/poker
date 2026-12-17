import { expect, test } from '@playwright/test';
import { createTable, onboard } from './helpers.js';

test('host can lock entry, transfer host and remove a guest between hands', async ({ browser, baseURL }, info) => {
  const contexts = await Promise.all([browser.newContext(), browser.newContext({ viewport: { width: 390, height: 844 } })]);
  try {
    const [host, guest] = await Promise.all(contexts.map(context => context.newPage()));
    await host.goto(baseURL!);
    const invite = await createTable(host, 'Avery');
    await host.getByRole('button', { name: 'Host controls' }).click();
    const hostPanel = host.getByRole('dialog', { name: 'Host controls' });
    await hostPanel.getByRole('button', { name: 'Lock table', exact: true }).click();
    await expect(hostPanel.getByRole('button', { name: 'Unlock table' })).toBeVisible();

    await guest.goto(invite);
    await onboard(guest, 'Blair', 'Open invite');
    const join = guest.getByRole('dialog', { name: 'Join a private table' });
    await join.getByRole('button', { name: 'Join table' }).click();
    await expect(join.getByText('This table is closed to you.')).toBeVisible();
    await hostPanel.getByRole('button', { name: 'Unlock table' }).click();
    await expect(hostPanel.getByRole('button', { name: 'Lock table', exact: true })).toBeVisible();
    await join.getByRole('button', { name: 'Join table' }).click();
    await expect(guest.getByRole('heading', { name: 'Friday Hold’em' })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Host controls' })).toHaveCount(0);
    await hostPanel.getByLabel('Seat capacity').selectOption('2');
    await expect(hostPanel.getByRole('status')).toHaveText('Seat capacity updated.');
    await expect(guest.getByRole('heading', { name: '2 of 2 seats filled' })).toBeVisible();
    await hostPanel.getByRole('button', { name: 'Transfer host to Blair' }).click();
    await hostPanel.getByRole('button', { name: 'Confirm' }).click();
    await guest.getByRole('button', { name: 'Host controls' }).click();
    const guestPanel = guest.getByRole('dialog', { name: 'Host controls' });
    await expect(guestPanel.getByRole('button', { name: 'Remove Avery' })).toBeVisible();
    await guest.screenshot({ path: info.outputPath('host-controls-mobile.png') });
    await guestPanel.getByRole('button', { name: 'Remove Avery' }).click();
    await guestPanel.getByRole('button', { name: 'Confirm' }).click();
    await expect(host.getByRole('heading', { name: 'Friday Hold’em' })).toHaveCount(0);
    await expect(guestPanel.getByRole('status')).toHaveText('Guest removed.');
  } finally {
    for (const context of contexts) {
      for (const p of context.pages()) {
        await p.close({ runBeforeUnload: false }).catch(() => {});
      }
      await context.close().catch(() => {});
    }
  }
});
