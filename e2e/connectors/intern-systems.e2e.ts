import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { ATTENDANCE, fakeDesktop, ID_MAKER, installedAt, LATEST, STUDIO } from '../support/fake-desktop';

// Intern Systems (packages/connectors/intern-systems): a shortcut on Home, APG Onboard's icon, that opens the interns'
// systems (APG Onboard, APG Certify and APG Daily Progress) at their Choose a system page, in the browser. The tests'
// dev server names no address, so it is Onboard's port on this computer. In the browser preview the new tab is caught
// here instead of opened.

test('is APG Onboard’s icon on Home', async ({ app, screen, browser }) => {
  await app.open('/');

  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  const width = await browser.evaluate(async () => {
    const img = document.querySelector('button[aria-label="Open Intern Systems"] img');

    return img instanceof HTMLImageElement ? img.decode().then(() => img.naturalWidth, () => 0) : 0;
  });

  expect(width).toBeGreaterThan(0);
});

test('opens the Choose a system page of Onboard, Certify and Daily Progress', async ({ app, screen, browser }) => {
  await app.open('/');
  // Write what would open in a new tab onto the page, where the locator below waits for it.
  await browser.evaluate(() => {
    window.open = (url) => {
      document.body.append(Object.assign(document.createElement('output'), { textContent: `Opened ${String(url)}` }));

      return null;
    };
  });

  await screen.getByRole('button', 'Open Intern Systems').tap();

  await expect(screen.getByText('Opened http://localhost:4310/systems')).toBeVisible();
});

test('on the desktop, offers no update: the systems are served, so they are always the latest', async ({ app, screen, browser }) => {
  await fakeDesktop(browser, { installed: [installedAt(ATTENDANCE, '0.2.20'), installedAt(ID_MAKER, '2.0.3'), installedAt(STUDIO, '2.7.0.0')], releases: LATEST });
  await app.open('/');

  await expect(screen.getByRole('button', /^Update to/)).toHaveCount(3);
  await expect(screen.getByRole('group', 'Intern Systems').getByRole('button', /^Update to/)).toHaveCount(0);
});
