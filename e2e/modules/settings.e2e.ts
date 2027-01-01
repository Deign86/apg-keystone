import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openSettings, SETTINGS, settingsList } from '../support/rail';

// Settings (packages/modules/settings, docs/adr/0081): one entry at the foot of the rail, its list on the left and the
// page on the right. What each page does is in that page's own file; a phone's list is e2e/mobile/shell.e2e.ts, and what
// each role sees e2e/cloud/accounts.e2e.ts.

test('is one entry at the foot of the rail, and opens on its first page beside the list in its groups', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  // The rail names none of its pages.
  for (const title of SETTINGS) await expect(rail.getByRole('button', title)).toBeHidden();
  await rail.getByRole('button', /^Settings/).tap();

  await expect(screen.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();
  const list = screen.getByRole('navigation', 'Settings');

  await expect(list.getByRole('region', 'You').getByRole('button')).toHaveText(['My Profile', 'This Device', 'Appearance', 'Preferences']);
  await expect(list.getByRole('region', 'Company').getByRole('button')).toHaveText(['Company Details', 'Bank Accounts']);
  await expect(list.getByRole('region', 'Admin').getByRole('button')).toHaveText(['User Accounts', 'Roles', 'Claude API Key', 'Backup and Data']);
});

test('opens every page from its list, marks it there, and keeps Settings marked in the rail', async ({ app, screen }) => {
  await app.open('/');

  for (const title of SETTINGS) {
    await openSettings(screen, title);

    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(screen.getByRole('navigation', 'Settings').getByRole('button', title)).toHaveAttribute('aria-current', 'page');
    await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /^Settings/)).toHaveAttribute('aria-current', 'page');
    await expect(screen.getByText('This screen hit a problem')).toBeHidden();
  }
});

test('opens a page at the address it always had, and again after a reload', async ({ app, screen, browser }) => {
  for (const [id, title] of [['profile', 'My Profile'], ['company', 'Company Details'], ['banks', 'Bank Accounts'], ['accounts', 'User Accounts'], ['roles', 'Roles'], ['claude-key', 'Claude API Key'], ['data', 'Backup and Data']] as const) {
    await app.open(`/#${id}`);
    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }

  await browser.reload();
  await expect(screen.getByRole('heading', { name: 'Backup and Data', level: 1 })).toBeVisible();
  await expect(settingsList(screen)).toHaveText(SETTINGS);
});
