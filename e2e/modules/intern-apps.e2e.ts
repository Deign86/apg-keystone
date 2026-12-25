import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

// The interns' apps in Keystone's menu (docs/adr/0088) are there only where their pages are built in and people sign in,
// which this suite's Keystone does not do: here it is as before them. With them, e2e/cloud/intern-apps.e2e.ts.

test('without the interns\' apps built in, the menu has none and Home keeps the shortcut to their desktop app', async ({ app, screen }) => {
  await app.open('#onboard');
  const rail = screen.getByRole('navigation', 'Keystone');

  // Their address opens Home, not a page that is not there.
  await expect(rail.getByRole('button', 'Home')).toBeVisible();
  await expect(rail.getByRole('button', 'Onboard')).toHaveCount(0);
  await expect(rail.getByRole('button', 'Interns')).toHaveCount(0);
  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();
});
