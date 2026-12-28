import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openSettings } from '../support/rail';

// Roles (packages/modules/roles) in a build that keeps its records on this computer, where nobody signs in: every screen
// opens, so it says there are none. Ticking what a role opens, in the cloud, is e2e/cloud/roles.e2e.ts.

test('is a page of Settings, and has no roles on this computer', async ({ app, screen }) => {
  await app.open('/');
  await openSettings(screen, 'Roles');

  await expect(screen.getByRole('heading', { name: 'Roles', level: 1 })).toBeVisible();
  await expect(screen.getByText('This Keystone keeps its records on this computer, where nobody signs in, so every screen opens and there are no roles.')).toBeVisible();
  await expect(screen.getByRole('button', 'New role')).toBeHidden();
});
