import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { fakeDesktop, LATEST, startedApps } from '../support/fake-desktop';
import { openSettings } from '../support/rail';

// This Device (packages/modules/device) in the browser preview, which has no version and nothing to update.
// Installing on an iPhone is e2e/mobile/shell.e2e.ts; the browser's own dialog and a newer version need a built app and
// are packages/modules/device/test.

test('is a page of Settings that says what can be installed here, the version and its updates', async ({ app, screen }) => {
  await app.open('/');
  await openSettings(screen, 'This Device');

  await expect(screen.getByRole('heading', { name: 'This Device', level: 1 })).toBeVisible();
  await expect(screen.getByRole('region', 'Install').getByText('Nothing to do: Keystone is installed already, or this browser does not offer to install it now.')).toBeVisible();
  await expect(screen.getByRole('region', 'Version').getByText('Not known here.')).toBeVisible();
  await expect(screen.getByRole('region', 'Updates').getByText('This Keystone does not update itself.')).toBeVisible();
});

test('on the desktop, a newer Keystone is offered in the rail and here, says why it did not install, and restarts once it has', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [], releases: LATEST, update: { version: '1.1.0', failures: 1 } });
  await app.open('/#device');
  const notice = screen.getByRole('navigation', 'Keystone').getByRole('status');

  await expect(screen.getByRole('region', 'Version')).toContainText('1.0.0');
  // Keystone looks 4 seconds after it opens.
  await expect(notice).toContainText('Keystone 1.1.0 is ready.', { timeout: 15_000 });
  await expect(screen.getByRole('region', 'Updates')).toContainText('Keystone 1.1.0 is ready.');

  await notice.getByRole('button', 'Update and restart').tap();
  await expect(notice.getByRole('alert')).toHaveText('The update did not install: The download was cut off.');
  expect(await startedApps(browser)).toEqual([]);
  await notice.getByRole('button', 'Try again').tap();
  await expect.poll(() => startedApps(browser)).toEqual(['Keystone']);
});
