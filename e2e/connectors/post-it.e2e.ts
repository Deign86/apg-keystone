import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { askedGitHub, ATTENDANCE, fakeDesktop, installedAt, LATEST, POST_IT, startedApps } from '../support/fake-desktop';

// APG Post-It (packages/connectors/post-it): a shortcut on Home, Post-It's own icon, that starts the app the listings are
// posted to Facebook with (docs/adr/0091). The browser preview cannot start another app, so it opens its download page.
// On Keystone's desktop app (a fake Windows computer, e2e/support/fake-desktop.ts) it starts the installed app, or opens
// the download page when it is missing, and never offers an update.

test('is Post-It’s icon on Home', async ({ app, screen, browser }) => {
  await app.open('/');

  await expect(screen.getByRole('button', 'Open APG Post-It')).toBeVisible();

  const width = await browser.evaluate(async () => {
    const img = document.querySelector('button[aria-label="Open APG Post-It"] img');

    return img instanceof HTMLImageElement ? img.decode().then(() => img.naturalWidth, () => 0) : 0;
  });

  expect(width).toBeGreaterThan(0);
});

test('opening it in the browser preview opens its download page, and says it runs on a computer', async ({ app, screen, browser }) => {
  await app.open('/');
  // Write what would open in a new tab onto the page, where the locator below waits for it.
  await browser.evaluate(() => {
    window.open = (url) => {
      document.body.append(Object.assign(document.createElement('output'), { textContent: `Opened ${String(url)}` }));

      return null;
    };
  });
  await screen.getByRole('button', 'Open APG Post-It').tap();

  await expect(screen.getByText('Opened https://azure-cj.github.io/apr-post-it/')).toBeVisible();

  await expect(screen.getByRole('region', 'Notifications').getByText('APG Post-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.')).toBeVisible();
});

test('on the desktop, a computer without the app gets its download page', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [], releases: LATEST });
  await app.open('/');

  await screen.getByRole('button', 'Open APG Post-It').tap();

  await expect(screen.getByRole('region', 'Notifications').getByText('APG Post-It is not on this computer, so its download page is open. Install it, then open it here again.')).toBeVisible();
  expect(await startedApps(browser)).toEqual([]);
});

test('on the desktop, an installed copy is started, and offered no update from Keystone', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [installedAt(ATTENDANCE, '0.2.20'), installedAt(POST_IT, '1.1.9')], releases: LATEST });
  await app.open('/');

  // The attendance tracker's offer shows, so Home has asked about the installed apps by then.
  await expect(screen.getByRole('group', 'Attendance Tracker').getByRole('button', 'Update to 0.2.57')).toBeVisible();
  await expect(screen.getByRole('group', 'APG Post-It').getByRole('button', /^Update to/)).toHaveCount(0);

  await screen.getByRole('button', 'Open APG Post-It').tap();

  await expect.poll(() => startedApps(browser)).toEqual([POST_IT.path]);
  expect(await askedGitHub(browser)).not.toContain('azure-cj/apr-post-it');
});
