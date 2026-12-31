import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openSettings } from '../support/rail';

// Preferences (packages/modules/preferences, docs/adr/0085): how Keystone works on this device.

test('opens Keystone on the screen picked, and at an address asked for all the same', async ({ app, screen }) => {
  await app.open('/');
  await expect(screen.getByRole('region', 'Waiting on you')).toBeVisible();

  await openSettings(screen, 'Preferences');
  await screen.getByRole('combobox', 'Open Keystone on').tap();
  await screen.getByRole('option', 'Check Vouchers').tap();

  await app.open('/?again');
  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeVisible();
  await app.open('/?again#billing');
  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
});

test('narrows the side menu to its icons, still so after a reload, and opens it again', async ({ app, screen, browser }) => {
  await app.open('/#preferences');
  await screen.getByRole('radio', 'Icons only').tap();
  await expect(screen.getByRole('button', 'Open the rail')).toBeVisible();

  await browser.reload();
  await expect(screen.getByRole('radio', 'Icons only')).toBeChecked();
  await screen.getByRole('button', 'Open the rail').tap();
  await expect(screen.getByRole('radiogroup', 'Side menu').getByRole('radio', 'Full')).toBeChecked();
});

test('shows as many rows a page as picked', async ({ app, screen }) => {
  await app.open('/#directory');
  await screen.getByRole('group', 'Show').getByRole('button', /^All/).tap();
  await expect(screen.getByText('1–10 of 11')).toBeVisible();

  await openSettings(screen, 'Preferences');
  await screen.getByRole('radiogroup', 'Rows in a list').getByRole('radio', '25').tap();
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /Directory$/).tap();
  await screen.getByRole('group', 'Show').getByRole('button', /^All/).tap();
  await expect(screen.getByText('1–10 of 11')).toBeHidden();
  await expect(screen.getByRole('main').getByRole('table').getByRole('row')).toHaveCount(12);
});

test('leaves a message up until it is closed', async ({ app, screen }) => {
  await app.open('/#preferences');
  await screen.getByRole('radio', 'Until I close them').tap();
  await app.open('/#company');
  await screen.getByRole('button', 'Save company details').tap();
  const message = screen.getByRole('dialog', /^Company details saved/);

  await expect(message).toBeVisible();
  // Its button to close it is read out only once the message is pointed at.
  await message.hover();
  await message.getByRole('button', 'Dismiss').tap();
  await expect(message).toBeHidden();
});
