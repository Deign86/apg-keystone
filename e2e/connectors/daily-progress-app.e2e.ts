import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { ATTENDANCE, fakeDesktop, ID_MAKER, installedAt, LATEST, STUDIO } from '../support/fake-desktop';
import { DAILY_PROGRESS_APP_URL } from '../support/served-apps';

// APG Daily Progress Report (packages/connectors/daily-progress-app): a shortcut on Home, the app’s logo, that opens it
// in the browser, at the address the build was given (docs/adr/0069; the dev server's is made up, e2e/support/served-apps.ts).
// That works the same in the browser preview, where the new tab is caught here instead of opened.

test('is the Daily Progress Report’s logo on Home', async ({ app, screen, browser }) => {
  await app.open('/');

  await expect(screen.getByRole('button', 'Open APG Daily Progress Report')).toBeVisible();

  const width = await browser.evaluate(async () => {
    const img = document.querySelector('button[aria-label="Open APG Daily Progress Report"] img');

    return img instanceof HTMLImageElement ? img.decode().then(() => img.naturalWidth, () => 0) : 0;
  });

  expect(width).toBeGreaterThan(0);
});

test('opens the app at its address', async ({ app, screen, browser }) => {
  await app.open('/');
  // Write what would open in a new tab onto the page, where the locator below waits for it.
  await browser.evaluate(() => {
    window.open = (url) => {
      document.body.append(Object.assign(document.createElement('output'), { textContent: `Opened ${String(url)}` }));

      return null;
    };
  });

  await screen.getByRole('button', 'Open APG Daily Progress Report').tap();

  await expect(screen.getByText(`Opened ${new URL(DAILY_PROGRESS_APP_URL).href}`)).toBeVisible();
});

test('on the desktop, offers no update: the app is served, so it is always its latest', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [installedAt(ATTENDANCE, '0.2.20'), installedAt(ID_MAKER, '2.0.3'), installedAt(STUDIO, '2.7.0.0')], releases: LATEST });
  await app.open('/');

  // Every installed app behind its latest release is offered it, and the served app asks nothing.
  await expect(screen.getByRole('button', /^Update to/)).toHaveCount(3);
  await expect(screen.getByRole('group', 'APG Daily Progress Report').getByRole('button', /^Update to/)).toHaveCount(0);
});
