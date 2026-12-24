import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openAccountMenu, settingsList } from '../support/rail';

// My Profile (packages/modules/profile) in a build that keeps its records on this computer, where nobody signs in: it says
// so and offers no name to change. Changing your name in the cloud is e2e/cloud/accounts.e2e.ts, and your password too.

test('is in the menu under the name at the foot of the rail, a page of Settings, and has no profile to change on this computer', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  await expect(rail.getByRole('button', 'My Profile')).toBeHidden();
  await openAccountMenu(screen);
  await rail.getByRole('button', 'My Profile').tap();

  await expect(screen.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();
  // It opens in Settings, first in its list, and Settings is what the rail marks; the menu closes.
  await expect(settingsList(screen).first()).toHaveAttribute('aria-current', 'page');
  await expect(rail.getByRole('button', /^Settings/)).toHaveAttribute('aria-current', 'page');
  await expect(rail.getByRole('button', 'My Profile')).toBeHidden();
  await expect(screen.getByText('This Keystone keeps its records on this computer, where nobody signs in, so there is no profile to change.')).toBeVisible();
  await expect(screen.getByRole('form', 'Your profile')).toBeHidden();
});
