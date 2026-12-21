import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openAccountMenu } from '../support/rail';

// Profile (packages/modules/profile) in a build that keeps its records on this computer, where nobody signs in: it says
// so and offers no name to change. Changing your name in the cloud is e2e/cloud/accounts.e2e.ts.

test('is in the menu under the name at the foot of the rail, and has no profile to change on this computer', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  await expect(rail.getByRole('button', 'Profile')).toBeHidden();
  await openAccountMenu(screen);
  await rail.getByRole('button', 'Profile').tap();

  await expect(screen.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible();
  // Open, it keeps its menu open, and is the screen the rail marks.
  await expect(rail.getByRole('button', 'Profile')).toHaveAttribute('aria-current', 'page');
  await expect(screen.getByRole('main').getByText('Your account', { exact: true })).toBeVisible();
  await expect(screen.getByText('This Keystone keeps its records on this computer, where nobody signs in, so there is no profile to change.')).toBeVisible();
  await expect(screen.getByRole('form', 'Your profile')).toBeHidden();
});
