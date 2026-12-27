import { test, type Browser } from '@e2e-dev/web';
import { expect, type App, type Screen } from 'e2e';
import { anotherComputer } from '../cloud/another-computer';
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

/** Daily Progress with nothing saved yet asks how to start; opened again, it is live, as it is every day after. */
async function startProgress(screen: Screen, browser: Browser) {
  await screen.getByRole('button', 'Start with no records').tap(OPENS);
  await expect(screen.getByText('Saving…')).toBeVisible(OPENS);
  await expect(screen.getByText('Saving…')).toHaveCount(0, OPENS);
  await browser.reload();
  await expect(screen.getByText(/^Live/)).toBeVisible(OPENS);
}

/** Lets `minutes` pass on the page's clock, with nobody touching it. */
const leave = (browser: Browser, minutes: number) => browser.evaluate((ms: number) => {
  const now = Date.now;

  Date.now = () => now() + ms;
}, minutes * 60_000);

test('an intern HR adds, a removal and its undo show on another open Daily Progress, whose school report stays where it is', { timeout: 180_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });
  await app.open('/interns/progress');
  await startProgress(screen, browser);
  const other = await anotherComputer(browser, await makeAccount('marketing-intern', 'Bianca Torres'));

  try {
    const { page } = other;

    await page.goto(new URL('/interns/progress', page.url()).href);
    await page.getByText(/^Live/).waitFor(OPENS);

    // Onboard shares its interns' names the moment one is added; the other page was open before that.
    await screen.getByRole('navigation', 'Interns\' systems').getByRole('link', 'Onboard').tap();
    await screen.getByRole('button', 'Add intern').first().tap(OPENS);
    const form = screen.getByRole('dialog', /Add intern/);

    await form.getByLabel(/^First name/).fill('Nina');
    await form.getByLabel(/^Last name/).fill('Lopez');
    await form.getByLabel(/^Email/).fill('nina.lopez@example.test');
    await form.getByLabel(/^Employee ID/).fill('APG-2027-152');
    await form.getByRole('button', /^(Add|Save)/).tap();
    await expect(form).toHaveCount(0, OPENS);

    await page.getByRole('button', { name: 'Add intern present today' }).first().click();
    await page.getByRole('group', { name: 'Active interns' }).getByRole('checkbox', { name: 'Nina' }).click(OPENS);
    await page.getByRole('button', { name: 'Add 1 to the list' }).click();
    await screen.getByRole('navigation', 'Interns\' systems').getByRole('link', 'Daily Progress').tap();
    await expect(screen.getByRole('region', 'Nina\'s tasks')).toBeVisible(OPENS);

    // The other person writes last week's school report while tasks change here.
    await page.getByRole('button', { name: 'Weekly School Report' }).click();
    const report = page.getByRole('dialog', { name: 'Weekly school report' });

    await report.getByRole('button', { name: /^Start/ }).click();
    await report.getByRole('button', { name: 'Previous month' }).click();
    await report.getByRole('button', { name: /October 26, 2026/ }).click();
    const monday = report.getByRole('row', { name: /October 26, 2026/ }).getByRole('textbox');

    await monday.click();
    await page.keyboard.type('Met the ');

    await screen.getByRole('textbox', 'New task for Nina').fill('Called the owner of Unit 5');
    await browser.keyboard.press('Enter');
    await screen.getByRole('button', 'Remove the task Called the owner of Unit 5').tap();
    await expect(screen.getByRole('button', 'Undo')).toBeVisible();
    // Long enough for both saves to reach the other computer.
    await page.waitForTimeout(3_000);
    await page.keyboard.type('school coordinator');
    expect(await monday.inputValue()).toBe('Met the school coordinator');
    await report.getByRole('button', { name: 'Close' }).first().click();

    await page.getByText('Called the owner of Unit 5').waitFor({ state: 'detached', ...OPENS });
    await screen.getByRole('button', 'Undo').tap();
    await page.getByText('Called the owner of Unit 5').waitFor(OPENS);
  } finally {
    await other.close();
  }
});

test('the interns\' pages ask before signing out, over whatever is open, and stay for an answer', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });
  await app.open('/interns/onboard');
  await screen.getByRole('button', 'Add intern').first().tap(OPENS);
  const form = screen.getByRole('dialog', /Add intern/);

  await form.getByLabel(/^First name/).fill('Nina');
  const ask = screen.getByRole('alertdialog', 'Still there?');

  await leave(browser, 8);
  await expect(ask).toBeHidden();
  await leave(browser, 1.2);
  await expect(ask).toContainText(/It signs out in \d+ seconds? to keep APG.s records safe\./);
  await ask.getByRole('button', 'Stay signed in').tap();
  await expect(ask).toBeHidden();
  // What was typed is still there.
  await expect(form.getByLabel(/^First name/)).toHaveValue('Nina');

  // Signed out with the form still open: no question from the browser may leave the records on the screen.
  await leave(browser, 9.2);
  await ask.getByRole('button', 'Sign out now').tap();
  await expect(screen.getByRole('heading', { name: 'Welcome back, Liza', level: 1 })).toBeVisible(OPENS);
});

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

test('a window open on an intern stays theirs, with what is typed in it, when someone else corrects their name', { timeout: 180_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });
  await app.open('/interns/progress');
  await startProgress(screen, browser);

  // Two interns added by hand here: those from Onboard keep the name Daily Progress first gave them.
  await screen.getByRole('button', 'Manage interns').tap();
  const manage = screen.getByRole('dialog', 'Manage interns');

  for (const name of ['Ana Cruz', 'Mia Tan']) {
    await manage.getByRole('textbox', 'Full name').first().fill(name);
    await manage.getByRole('button', 'Add intern').tap();
    await expect(manage.getByText(new RegExp(`^Added ${name}`))).toBeVisible();
  }

  const other = await anotherComputer(browser, await makeAccount('marketing-intern', 'Bianca Torres'));

  try {
    const { page } = other;

    await page.goto(new URL('/interns/progress', page.url()).href);
    await page.getByText(/^Live/).waitFor(OPENS);
    await page.getByRole('button', { name: 'Intern Turnover' }).click();
    const turnover = page.getByRole('dialog', { name: 'Intern turnover' });

    // Once the interns added a moment ago are here, it is open on the first of them.
    await expect.poll(() => turnover.getByRole('combobox', { name: 'Intern' }).inputValue(), OPENS).toContain('ANA');
    await turnover.getByRole('combobox', { name: 'Intern' }).fill('Mia');
    await turnover.getByRole('option', { name: /MIA/ }).click(OPENS);
    await turnover.getByRole('button', { name: 'Add a task' }).click();
    await turnover.getByRole('textbox').last().fill('Handed to Ana');

    await manage.getByPlaceholder('Search an Emp. No. (APG-2026-104), name or role').fill('Mia');
    await manage.getByRole('textbox', 'Full name for Mia Tan').fill('Mya Tan');
    await expect.poll(() => turnover.getByRole('combobox', { name: 'Intern' }).inputValue(), OPENS).toContain('MYA');
    expect(await turnover.getByRole('textbox').last().inputValue()).toBe('Handed to Ana');
  } finally {
    await other.close();
  }
});
