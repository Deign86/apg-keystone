import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { askedGitHub, ATTENDANCE, fakeDesktop, installedAt, INTERN_SYSTEMS, LATEST } from '../support/fake-desktop';

// Intern Systems (packages/connectors/intern-systems): a shortcut on Home, APG Onboard's icon, that opens APG Intern
// Systems, the interns' systems as a desktop app on Keystone's Firebase (docs/adr/0070), as the attendance tracker's
// shortcut opens its app. The browser preview cannot start another app, so it opens its download page. On Keystone's
// desktop app (a fake Windows computer, e2e/support/fake-desktop.ts) it installs the app when it is missing, and Home
// says when a newer version is out, under its shortcut (docs/adr/0029, 0035).

test('is APG Onboard’s icon on Home', async ({ app, screen, browser }) => {
  await app.open('/');

  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  const width = await browser.evaluate(async () => {
    const img = document.querySelector('button[aria-label="Open Intern Systems"] img');

    return img instanceof HTMLImageElement ? img.decode().then(() => img.naturalWidth, () => 0) : 0;
  });

  expect(width).toBeGreaterThan(0);
});

test('opening it in the browser preview opens its download page, to install it on a computer', async ({ app, screen, browser }) => {
  await app.open('/');
  // Write what would open in a new tab onto the page, where the locator below waits for it.
  await browser.evaluate(() => {
    window.open = (url) => {
      document.body.append(Object.assign(document.createElement('output'), { textContent: `Opened ${String(url)}` }));

      return null;
    };
  });
  await screen.getByRole('button', 'Open Intern Systems').tap();

  await expect(screen.getByText('Opened https://github.com/Deign86/apg-onboarding-system/releases/latest')).toBeVisible();

  await expect(screen.getByRole('region', 'Notifications').getByText('APG Intern Systems runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.')).toBeVisible();
});

test('on the desktop, a computer without the app gets its installer from the latest release', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [], releases: LATEST });
  await app.open('/');

  await screen.getByRole('button', 'Open Intern Systems').tap();

  await expect(screen.getByRole('region', 'Notifications').getByText('APG Intern Systems 0.1.1 was not on this computer. Its installer is open: finish it, then open APG Intern Systems here again.')).toBeVisible();
});

test('on the desktop, an older copy is offered its newer version under its shortcut, and the installer opens', async ({ app, screen, browser }) => {
  // The app has no updater of its own: Home is the only place a newer version is offered.
  await fakeDesktop(browser, { installed: [installedAt(INTERN_SYSTEMS, '0.0.9')], releases: LATEST });
  await app.open('/');

  const shortcut = screen.getByRole('group', 'Intern Systems');

  await shortcut.getByRole('button', 'Update to 0.1.1').tap();

  await expect(screen.getByRole('region', 'Notifications').getByText('The installer for APG Intern Systems 0.1.1 is open. Close APG Intern Systems first, then finish the installer.')).toBeVisible();
  await expect(shortcut.getByRole('button', 'Update to 0.1.1')).toBeHidden();
});

test('on the desktop, a copy at the latest version is offered nothing', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [installedAt(ATTENDANCE, '0.2.20'), installedAt(INTERN_SYSTEMS, '0.1.1')], releases: LATEST });
  await app.open('/');

  // Asked first (shortcuts are asked in Home's order), so the attendance tracker's offer shows before this one is asked.
  await expect(screen.getByRole('group', 'Attendance Tracker').getByRole('button', 'Update to 0.2.57')).toBeVisible();
  await expect.poll(() => askedGitHub(browser)).toContain('Deign86/apg-onboarding-system');
  await expect(screen.getByRole('group', 'Intern Systems').getByRole('button', /^Update to/)).toHaveCount(0);
});
