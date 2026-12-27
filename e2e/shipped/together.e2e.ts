import { test, type Browser } from '@e2e-dev/web';
import { expect, type App, type Screen } from 'e2e';
import { emptyCloud, emptyFiles, expectHome, makeAccount, recordsInCloud, signIn } from '../cloud/emulators';

// The interns' apps left open: beside another person's, in a second tab, and with nobody at the computer. Their real
// pages, in Keystone as it ships.

const OPENS = { timeout: 30_000 };

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

async function openedByHr({ app, screen }: { app: App; screen: Screen }) {
  const hr = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);

  return hr;
}

/** Lets `minutes` pass on the page's clock, with nobody touching it. */
const leave = (browser: Browser, minutes: number) => browser.evaluate((ms: number) => {
  const now = Date.now;

  Date.now = () => now() + ms;
}, minutes * 60_000);

test('a Keystone tab left behind does not sign out the tab where the interns\' pages are being used', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });

  // Another tab of the same browser, busy in an interns' app: all this one sees of it is the time it notes.
  const usedElsewhere = () => browser.evaluate(() => {
    localStorage.setItem('keystone-last-used', String(Date.now()));

    return true;
  });

  const ask = screen.getByRole('alertdialog', 'Still there?');

  await leave(browser, 9.2);
  await expect(ask).toBeVisible();
  await usedElsewhere();
  await expect(ask).toBeHidden();
  await leave(browser, 8);
  await usedElsewhere();
  await leave(browser, 8);
  await expect(ask).toBeHidden();
  await expectHome(screen);

  // Nobody anywhere: it signs out as before.
  await leave(browser, 10.1);
  await expect(screen.getByRole('heading', { name: 'Welcome back, Liza', level: 1 })).toBeVisible(OPENS);
});
