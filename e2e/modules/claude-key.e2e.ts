import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openSettings } from '../support/rail';

// Claude API Key (packages/modules/claude-key) in a build that keeps its records on this computer, where nobody signs in: there is
// nowhere safe to keep a key, so none is asked for. Putting one in, in the cloud, is e2e/cloud/claude.e2e.ts.

test('is a page of Settings, and asks for no key on this computer', async ({ app, screen }) => {
  await app.open('/');
  await openSettings(screen, 'Claude API Key');

  await expect(screen.getByRole('heading', { name: 'Claude API Key', level: 1 })).toBeVisible();
  await expect(screen.getByText('The key is kept with APG\'s records in the cloud: there, the CEO and IT put it in.')).toBeVisible();
  await expect(screen.getByRole('button', 'Save key')).toHaveCount(0);
});
