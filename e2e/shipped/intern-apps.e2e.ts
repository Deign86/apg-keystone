import { readFileSync } from 'node:fs';
import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { emptyCloud, emptyFiles, expectHome, idToken, list, makeAccount, recordsInCloud, setAs, signIn, type Role, words } from '../cloud/emulators';

// The interns' apps inside Keystone as it ships (docs/adr/0088), their real pages: one sign-in, the way there and back,
// and who opens what. What Keystone's own menu shows for each role is in e2e/cloud/intern-apps.e2e.ts.

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

/** Daily Progress with nothing saved yet asks how to start, once for the whole company. */
async function startProgress(screen: Screen) {
  await screen.getByRole('button', 'Start with no records').tap({ timeout: 30_000 });
  // It saves the day it opens on a few seconds later. Leaving before that is asked about, as it should be.
  await expect(screen.getByText('Saving…')).toBeVisible({ timeout: 30_000 });
  await expect(screen.getByText('Saving…')).toHaveCount(0, { timeout: 30_000 });
}

test('HR opens each app from the menu and comes back, signed in once', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const hr = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);
  // The desktop app's shortcut is still there, with the pages in the menu (docs/adr/0099).
  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Onboard').tap();
  await expect(screen.getByRole('heading', { name: 'Interns', exact: true })).toBeVisible({ timeout: 30_000 });

  // Side by side there, and none of them asks who it is again.
  const systems = screen.getByRole('navigation', 'Interns\' systems');

  await systems.getByRole('link', 'Certify').tap();
  await expect(systems.getByRole('link', 'Certify')).toHaveAttribute('aria-current', 'page', { timeout: 30_000 });
  await systems.getByRole('link', 'Daily Progress').tap();
  await startProgress(screen);
  await expect(systems.getByRole('link', 'Daily Progress')).toHaveAttribute('aria-current', 'page', { timeout: 30_000 });

  // Loaded again at its own address, which only Keystone's page answers, it is the same page.
  await systems.getByRole('link', 'Onboard').tap();
  await expect(screen.getByRole('heading', { name: 'Interns', exact: true })).toBeVisible({ timeout: 30_000 });
  expect(await browser.evaluate(() => location.pathname)).toMatch(/^\/interns\/onboard/);
  await browser.reload();
  await expect(screen.getByRole('heading', { name: 'Interns', exact: true })).toBeVisible({ timeout: 30_000 });

  await screen.getByRole('link', 'Keystone').tap();
  await expectHome(screen);
});

for (const role of ['marketing', 'intern', 'accounting-intern', 'marketing-intern'] satisfies Role[]) {
  test(`${role} is told that Onboard and Certify are closed, and opens Daily Progress`, { timeout: 120_000 }, async ({ app, screen }) => {
    const other = await makeAccount(role, 'Bianca Torres');

    await recordsInCloud();
    await app.open('/');
    await signIn(screen, other);
    await expectHome(screen);

    for (const [at, name] of [['onboard', 'APG Onboard'], ['certify', 'APG Certify']]) {
      await app.open(`/interns/${at}`);
      await expect(screen.getByRole('heading', 'This isn’t open to your account')).toBeVisible({ timeout: 30_000 });
      await expect(screen.getByText(new RegExp(`^${name} .*only HR, IT, staff and the CEO open it`))).toBeVisible();
    }

    await screen.getByRole('link', 'Open Daily Progress').tap();
    await startProgress(screen);
    await screen.getByRole('link', 'Keystone').tap();
    await expectHome(screen);
  });
}

// HR's own role is newer than the interns' apps' list of who opens them (docs/adr/0092).
for (const role of ['hr', 'it-intern'] satisfies Role[]) {
  test(`${role} opens Onboard and Certify`, { timeout: 120_000 }, async ({ app, screen }) => {
    await recordsInCloud();
    await app.open('/');
    await signIn(screen, await makeAccount(role, 'Liza Bautista'));
    await expectHome(screen);

    await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Onboard').tap();
    await expect(screen.getByRole('heading', { name: 'Interns', exact: true })).toBeVisible({ timeout: 30_000 });

    const systems = screen.getByRole('navigation', 'Interns\' systems');

    await systems.getByRole('link', 'Certify').tap();
    await expect(systems.getByRole('link', 'Certify')).toHaveAttribute('aria-current', 'page', { timeout: 30_000 });
    await expect(screen.getByRole('heading', 'This isn’t open to your account')).toHaveCount(0);
  });
}

// The interns' apps read the ticks themselves, so they and Keystone's menu say the same (docs/adr/0095).
for (const [role, opens] of [['marketing', true], ['hr-intern', false]] satisfies [Role, boolean][]) {
  test(`${role} ${opens ? 'opens Onboard once it is ticked for them' : 'is told Onboard is closed once it is unticked for them'}`, { timeout: 120_000 }, async ({ app, screen }) => {
    const owner = await makeAccount('owner');
    const ticked = { name: words('Ticked'), kind: words(role), opens: list([words(opens ? 'onboard' : 'progress')]), gives: list([]), lists: list([]), by: words(owner.uid) };

    expect(await setAs(await idToken(owner), `/roles/${role}`, ticked)).toBe(200);
    await recordsInCloud();
    await app.open('/');
    await signIn(screen, await makeAccount(role, 'Liza Bautista'));
    await expectHome(screen);

    await app.open('/interns/onboard');
    await expect(opens ? screen.getByRole('heading', { name: 'Interns', exact: true }) : screen.getByRole('heading', 'This isn’t open to your account')).toBeVisible({ timeout: 30_000 });
  });
}

test('the progress report downloads from inside Keystone, as a PDF and as a Word file', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const hr = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);
  await app.open('/interns/progress');
  await startProgress(screen);

  await screen.getByRole('button', 'Add intern present today').first().tap();
  await screen.getByLabel('Find an intern').fill('MARIA');
  await screen.getByRole('button', { name: 'Add Maria', exact: true }).tap();
  await expect(screen.getByText('Look for listing and inquiries').first()).toBeVisible();
  await screen.getByRole('button', 'Download Report').tap();

  // Its writers and fonts load only now, from Keystone's own address. A PDF starts with %PDF, a Word file with PK.
  for (const [button, ending, starts] of [['Download PDF', '.pdf', '%PDF'], ['Download Word', '.docx', 'PK']]) {
    const file = await browser.waitForDownload(() => screen.getByRole('button', button).tap(), { timeout: 30_000 });

    expect(file.suggestedFilename).toBe(`APG-Daily_Progress_Report-2026-11-02${ending}`);
    expect(readFileSync(file.absolutePath).toString('latin1', 0, starts.length)).toBe(starts);
  }

  // The button is off while its file is made, and loses the focus: Escape still closes the pop-up.
  const report = screen.getByRole('dialog', 'Download progress report');

  await expect(report.getByRole('button', 'Download Word')).toBeEnabled();
  await browser.keyboard.press('Escape');
  await expect(report).toHaveCount(0);
});
