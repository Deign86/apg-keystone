import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openSettings } from '../support/rail';

// User Accounts (packages/modules/accounts) in a build that keeps its records on this computer, where nobody signs in:
// it says so and offers no account to make. The CEO making accounts in the cloud is e2e/cloud/accounts.e2e.ts.

test('is a page of Settings, and has no accounts to make on this computer', async ({ app, screen }) => {
  await app.open('/');
  await openSettings(screen, 'User Accounts');

  await expect(screen.getByRole('heading', { name: 'User Accounts', level: 1 })).toBeVisible();
  await expect(screen.getByText('This Keystone keeps its records on this computer, where nobody signs in, so there are no accounts to make.')).toBeVisible();
  await expect(screen.getByText('Accounts come with APG\'s records in the cloud: there, the CEO makes one here for each staff member, and they sign in with it on any computer or phone.')).toBeVisible();
  await expect(screen.getByRole('button', 'Make account')).toBeHidden();
  await expect(screen.getByRole('button', 'Change password')).toBeHidden();
});
