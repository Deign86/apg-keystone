import { test, type Browser } from '@e2e-dev/web';
import { expect, type App, type Screen } from 'e2e';
import { emptyCloud, emptyFiles, expectHome, FIRESTORE_EMULATOR, makeAccount, recordsInCloud, signIn, STORAGE_EMULATOR } from '../cloud/emulators';

// The interns' apps on weak internet: opening while Keystone's records are out of reach, and a file that does not go
// up. And the links HR makes for many interns at once, which only open for those with an email address.

const OPENS = { timeout: 40_000 };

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
}

/** Asks Onboard, whose server runs in the page, to add an intern: as one from the sheet, without what the form asks for. */
const addIntern = (browser: Browser, profile: Record<string, string>) => browser.evaluate(async (body: Record<string, string>) => {
  const answer = await fetch('/api/interns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // SAFETY: Onboard answers a new intern with their whole record, which has its number.
  const { id } = await answer.json() as { id: number };

  return id;
}, profile);

for (const [name, path, opened] of [
  ['Onboard', '/interns/onboard', 'Add intern'],
  ['Daily Progress', '/interns/progress', 'Start with no records'],
] as const) {
  test(`${name} opened while the records are out of reach says so, and opens on Try again without a new sign-in`, { timeout: 150_000 }, async ({ app, screen, browser }) => {
    await openedByHr({ app, screen });
    const records = `http://${FIRESTORE_EMULATOR}/**`;

    await browser.route(records, (route) => route.abort());
    await app.open(path);
    await expect(screen.getByRole('heading', 'The records did not open')).toBeVisible(OPENS);
    await expect(screen.getByRole('alert')).toContainText('Check this computer\'s internet connection');

    await browser.unroute(records);
    await screen.getByRole('button', 'Try again').tap();
    await expect(screen.getByRole('button', opened).first()).toBeVisible(OPENS);
  });
}

test('a file that does not go up is said while it waits, then given up, and Onboard goes on', { timeout: 180_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });
  await app.open('/interns/onboard');
  await expect(screen.getByRole('button', 'Add intern').first()).toBeVisible(OPENS);
  const id = await addIntern(browser, { firstName: 'Nina', lastName: 'Lopez' });

  await app.open(`/interns/onboard/interns/${id}`);
  const card = screen.getByRole('article', 'Recommendation or Endorsement Letter');
  const files = `http://${STORAGE_EMULATOR}/**`;

  await browser.route(files, (route) => route.abort());
  await card.getByRole('button', /^Upload the scanned copy/).setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await expect(screen.getByText('Still sending the file: 0%')).toBeVisible({ timeout: 15_000 });
  await expect(screen.getByText(/^Couldn't reach Keystone's Firebase, so nothing was saved\./)).toBeVisible({ timeout: 60_000 });
  await expect(screen.getByText('Still sending the file: 0%')).toHaveCount(0);

  await browser.unroute(files);
  await card.getByRole('button', /^Upload the scanned copy/).setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await expect(card.getByRole('button', /^Preview /)).toBeVisible(OPENS);
});

test('links for many interns leave out those with no email address, and say what to add', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await openedByHr({ app, screen });
  await app.open('/interns/onboard');
  await expect(screen.getByRole('button', 'Add intern').first()).toBeVisible(OPENS);
  await addIntern(browser, { firstName: 'Nina', lastName: 'Lopez' });
  await addIntern(browser, { firstName: 'Paolo', lastName: 'Reyes', email: 'paolo.reyes@example.test' });
  await browser.reload();

  // The tip about the tour is over the button.
  await screen.getByRole('button', 'Not now').tap(OPENS);
  await screen.getByRole('button', 'Intern links').first().tap(OPENS);
  const links = screen.getByRole('dialog', 'Intern links');
  const nina = links.getByRole('checkbox', /Nina Lopez/);

  await expect(nina).toBeDisabled();
  await expect(nina).not.toBeChecked();
  await expect(links.getByText('Add their email address first, with Edit profile on their record')).toBeVisible();
  await links.getByRole('button', 'Choose all').tap();
  await expect(nina).not.toBeChecked();
  await links.getByRole('button', 'Make 1 link').tap();
  await expect(links.getByText('1 new link made.')).toBeVisible(OPENS);
});
