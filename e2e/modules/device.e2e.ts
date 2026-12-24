import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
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
